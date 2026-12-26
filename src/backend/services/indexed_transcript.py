"""Storage checks and bounded keyword reads for indexed transcript sessions."""

from pymongo import DESCENDING
from pymongo.errors import PyMongoError

FORMAT = "indexed_messages.v1"
ROWS = "conversation_transcript_messages"
FIELDS = {
    "_id": 1,
    "transcript_format": 1,
    "transcript_count": 1,
    "transcript_revision": 1,
}
EMBEDDED = {"transcript_format": {"$exists": False}}


class HistoryConflict(PyMongoError):
    """Storage is unsupported, incomplete or has changed during this operation."""


def validate(parent):
    if parent.get("transcript_format") != FORMAT:
        raise HistoryConflict("Unsupported or mixed transcript storage")
    for key in ("transcript_count", "transcript_revision"):
        value = parent.get(key)
        if isinstance(value, bool) or not isinstance(value, int) or value < 0:
            raise HistoryConflict("Invalid transcript counters")
    return parent["transcript_count"]


def lexical_candidates(collection, query, projection, limit):
    """Search authorised sessions, combining title and message hits only once."""
    scope = {key: value for key, value in query.items() if key != "$text"}
    # Converted sessions keep their title but any embedded text is stale.
    title_only = {
        "transcript_format": FORMAT,
        "history": {"$exists": False},
        "conversation_search_text": {"$exists": False},
        "conversation_search_segments": {"$exists": False},
    }
    eligible = {"$and": [query, {"$or": [EMBEDDED, title_only]}]}
    cursor = collection.find(eligible, projection).sort(
        [("score", {"$meta": "textScore"}), ("updated_at", DESCENDING)]
    )
    results = {row["session_id"]: row for row in cursor.limit(limit)}
    for hit in _message_hits(collection, scope, query["$text"], limit):
        row = results.setdefault(hit["session_id"], hit)
        row["score"] = max(row["score"], hit["score"])
        row["conversation_search_segments"] = hit["conversation_search_segments"]
    return sorted(results.values(), key=lambda row: row["score"], reverse=True)[:limit]


def _message_hits(collection, scope, text, limit):
    """Rank one visible hit per authorised parent without loading whole histories."""
    from .chat_history_service import (
        _CONVERSATION_SEARCH_MAX_SEGMENT_CHARS,
        _conversation_search_segment,
    )

    query = {**scope, "transcript_format": {"$exists": True}}
    fields = {**FIELDS, "session_id": 1, "history": {"$slice": 1}}
    # The caller supplies the bounded, authorised session window. Reject mixed
    # formats rather than exposing an old projection left over from conversion.
    parents = {}
    for parent in collection.find(query, fields).limit(501):
        if len(parents) >= 500:
            raise HistoryConflict("Unbounded search scope")
        validate(parent)
        if "history" in parent:
            raise HistoryConflict("Competing histories")
        parents[parent["_id"]] = parent
    if not parents:
        return []

    pipeline = [
        {
            "$match": {
                "$text": text,
                "session": {"$in": list(parents)},
                "message.role": {"$in": ["user", "assistant"]},
                "message.content": {"$type": "string"},
            }
        },
        # Never return debug fields or an obsolete segment for edited content.
        {
            "$match": {
                "$expr": {
                    "$eq": [
                        "$search_segment.text",
                        {
                            "$substrCP": [
                                {"$trim": {"input": "$message.content"}},
                                0,
                                _CONVERSATION_SEARCH_MAX_SEGMENT_CHARS,
                            ]
                        },
                    ]
                }
            }
        },
        {
            "$project": {
                "session": 1,
                "position": 1,
                "text": "$search_segment.text",
                "message.role": 1,
                "message.turn_id": 1,
                "message.message_id": 1,
                "message.request_id": 1,
                "message.id": 1,
                "message.timestamp": 1,
                "score": {"$meta": "textScore"},
            }
        },
        {"$sort": {"score": -1, "position": 1}},
        {"$group": {"_id": "$session", "hit": {"$first": "$$ROOT"}}},
        {"$sort": {"hit.score": -1, "_id": 1}},
        {"$limit": limit},
    ]
    matches = []
    selected = {}
    for row in collection.database[ROWS].aggregate(pipeline, maxTimeMS=5000):
        parent = parents[row["_id"]]
        hit = row["hit"]
        pos = hit.get("position")
        if (
            isinstance(pos, bool)
            or not isinstance(pos, int)
            or not 0 <= pos < parent["transcript_count"]
        ):
            raise HistoryConflict("Search hit outside the committed transcript")
        # Rebuild the locator from the current message. A stored locator may
        # predate a reorder and must not inject arbitrary response fields.
        segment = _conversation_search_segment(
            {**hit["message"], "content": hit["text"]}, history_index=pos
        )
        if segment is None:
            continue
        selected[parent["_id"]] = parent
        matches.append(
            {
                "session_id": parent["session_id"],
                "score": hit["score"],
                "conversation_search_segments": [segment],
            }
        )

    if selected:
        current = collection.find({**query, "_id": {"$in": list(selected)}}, fields)
        if {doc["_id"]: doc for doc in current} != selected:
            raise HistoryConflict("Conversation changed during search")
    return matches
