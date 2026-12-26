"""Interoperate with indexed session records using an already authorised query.

The history service owns admission, search text and message preparation. This
module never converts an embedded session or derives authority from a child row.
"""

from uuid import uuid4

from bson import BSON
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

from .indexed_transcript import (
    EMBEDDED,
    FIELDS,
    FORMAT,
    ROWS,
    HistoryConflict,
)
from .indexed_transcript import (
    validate as _validate,
)

__all__ = [
    "EMBEDDED",
    "FIELDS",
    "FORMAT",
    "ROWS",
    "HistoryConflict",
    "append",
    "read_window",
    "turn_position",
]


def _current(query, parent):
    return {
        "$and": [
            query,
            {k: parent[k] for k in FIELDS},
            {"history": {"$exists": False}},
        ]
    }


def read_window(
    collection,
    query,
    doc,
    *,
    tail=None,
    offset=0,
    limit=None,
    field="history",
    debug=True,
):
    """Load positions individually so the complete session can exceed 16 MiB."""
    if not doc or "transcript_format" not in doc:
        return doc
    count = _validate(doc)
    if type(tail) is int and tail > 0:
        offset = max(0, count - tail)
    end = count if limit is None else min(count, offset + limit)
    rows = collection.database[ROWS]
    messages = []
    if offset < end:
        projection = (
            {"position": 1, "message": 1}
            if debug
            else {"message.llm_debug_data": 0, "search_segment": 0}
        )
        cursor = rows.find(
            {"session": doc["_id"], "position": {"$gte": offset, "$lt": end}},
            projection,
        ).sort("position", 1)
        for row in cursor:
            if row["position"] != offset + len(messages) or not isinstance(
                row.get("message"), dict
            ):
                raise HistoryConflict("Invalid transcript position or entry")
            messages.append(row["message"])
        if len(messages) != end - offset:
            raise HistoryConflict("Incomplete transcript window")
    if not collection.find_one(_current(query, doc), {"_id": 1}):
        raise HistoryConflict("Conversation changed during transcript read")
    return {**doc, field: messages, "history_length": count}


def append(collection, query, message, metadata, *, once=False):
    """Serialise with all other writers on the session document.

    Return (position, stored message, inserted) or None for a legacy/missing
    session. The caller must guard any subsequent embedded write independently.
    """
    parent = collection.find_one(query, FIELDS)
    if not isinstance(parent, dict) or "transcript_format" not in parent:
        return None
    _validate(parent)
    from .chat_history_service import _conversation_search_segment

    messages = collection.database[ROWS]
    source_id = str(uuid4())
    target = {"$and": [query, {"_id": parent["_id"], "history": {"$exists": False}}]}

    def write(tx):
        current = collection.find_one(
            target, {**FIELDS, "transcript_message_count": 1}, session=tx
        )
        if not current:
            raise HistoryConflict(
                "Session moved, disappeared or contains conflicting histories"
            )
        pos = _validate(current)
        total = current.get("transcript_message_count")
        if (
            not isinstance(total, int)
            or isinstance(total, bool)
            or not 0 <= total <= pos
        ):
            raise HistoryConflict("Invalid transcript message count")
        sid = current["_id"]
        if once:
            prior = messages.find_one(
                {"session": sid, "message.turn_id": message["turn_id"]}, session=tx
            )
            if prior:
                return prior["position"], prior["message"], False
        last = messages.find_one(
            {"session": sid}, {"position": 1}, sort=[("position", -1)], session=tx
        )
        if (last and last["position"] != pos - 1) or (not last and pos):
            raise HistoryConflict("Inconsistent transcript tail")
        row = {
            "session": sid,
            "position": pos,
            "message": message,
            "source_id": source_id,
        }
        segment = _conversation_search_segment(message, history_index=pos)
        if segment is not None:
            row["search_segment"] = segment
        if len(BSON.encode(row)) > 15 * 1024 * 1024:
            raise HistoryConflict("Transcript entry exceeds the storage limit")
        reset = (
            message.get("role") == "system" and message.get("content") == "__RESET__"
        )
        changed = collection.update_one(
            _current(query, current),
            {
                "$set": metadata,
                "$inc": {
                    "transcript_count": 1,
                    "transcript_revision": 1,
                    "transcript_message_count": int(not reset),
                },
            },
            session=tx,
        )
        if changed.matched_count != 1:
            raise HistoryConflict("Conversation changed before append")
        messages.insert_one(row, session=tx)
        return pos, message, True

    with collection.database.client.start_session() as session:
        return session.with_transaction(
            write,
            read_concern=ReadConcern("snapshot"),
            write_concern=WriteConcern("majority"),
        )


def turn_position(collection, query, doc, turn_id):
    count = _validate(doc)
    positions = list(
        collection.database[ROWS]
        .find({"session": doc["_id"], "message.turn_id": turn_id}, {"position": 1})
        .limit(2)
    )
    if not collection.find_one(_current(query, doc), {"_id": 1}):
        raise HistoryConflict("Conversation changed during turn lookup")
    if len(positions) == 1 and 0 <= positions[0]["position"] < count:
        return positions[0]["position"]
    return None
