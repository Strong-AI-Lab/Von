"""Consumer contract for a database shared with an indexed transcript writer."""

import mongomock
import pytest

from src.backend.services import chat_history_service as h
from src.backend.services import indexed_history as indexed

SCOPE = {"user_id": "#V#alice", "session_id": "same", "namespace": "#V#alice@lab"}


@pytest.fixture
def db(monkeypatch):
    db = mongomock.MongoClient().test
    monkeypatch.setattr(
        h, "get_chat_history_collection_service", lambda **_: db.chat_history
    )
    for org in ("other", "lab"):
        parent = db.chat_history.insert_one(
            {
                **SCOPE,
                "namespace": "#V#alice@" + org,
                "transcript_format": indexed.FORMAT,
                "transcript_count": 3,
                "transcript_revision": 4,
                "transcript_message_count": 2,
            }
        ).inserted_id
        for position in range(3):
            reset = position == 1
            db[indexed.ROWS].insert_one(
                {
                    "session": parent,
                    "position": position,
                    "message": {
                        "role": "system" if reset else "user",
                        "content": "__RESET__" if reset else org + str(position),
                        "turn_id": str(position),
                        "llm_debug_data": {"secret": "hidden"},
                    },
                }
            )
    return db


def test_page_tail_and_offsets_are_scoped_to_parent(db):
    page = h.get_chat_history_transcript_page(**SCOPE, page_size=1)
    assert page["messages"][0]["content"] == "lab0"
    assert page["next_offset"] == 1 and page["message_count"] == 3
    assert "hidden" not in str(page)
    assert h.get_chat_history_session_message_count(**SCOPE) == 2
    assert (
        h.get_chat_history_length(SCOPE["user_id"], namespace=SCOPE["namespace"]) == 2
    )
    state = h.get_chat_history_session_state(
        **SCOPE, history_tail_limit=1, include_debug=False
    )
    assert state["history_offset"] == 2 and state["history_truncated"]
    assert state["history"][0]["content"] == "lab2" and "hidden" not in str(state)
    segments, meta = h.get_chat_history_segments(
        **SCOPE, history_tail_limit=1, return_meta=True, include_debug=False
    )
    assert segments[0][0]["content"] == "lab2" and meta["history_truncated"]
    assert "hidden" not in str(segments)
    assert h.get_chat_history(**SCOPE)[0]["content"] == "lab0"


@pytest.mark.parametrize(
    "mismatch",
    [
        {"user_id": "#V#bob"},
        {"namespace": "#V#alice@unknown"},
        {"session_id": "absent"},
    ],
)
def test_foreign_and_missing_return_same_empty_page_and_cannot_append(db, mismatch):
    q = {**SCOPE, **mismatch}
    assert h.get_chat_history_transcript_page(
        **q
    ) == h.get_chat_history_transcript_page(**{**SCOPE, "session_id": "absent"})
    assert h.get_chat_history_session_state(**q) is None
    assert not h.append_message_to_history_once(
        **q, message={"role": "user", "content": "attempt", "turn_id": "new"}
    )["matched"]
    assert db[indexed.ROWS].count_documents({}) == 6
    assert not db.chat_history.count_documents({"history": {"$exists": True}})


@pytest.mark.parametrize("fault", ["dual", "gap", "future", "count", "duplicate"])
def test_inconsistent_record_is_never_an_empty_success(db, fault):
    parent = db.chat_history.find_one(SCOPE)
    key = {"session": parent["_id"], "position": 2}
    if fault == "gap":
        db[indexed.ROWS].delete_one(key)
    elif fault == "duplicate":
        db[indexed.ROWS].insert_one({**key, "message": {}})
    else:
        changes = {
            "dual": {"history": [{"role": "user", "content": "parallel"}]},
            "future": {"transcript_format": "unknown"},
            "count": {"transcript_count": True},
        }
        db.chat_history.update_one(SCOPE, {"$set": changes[fault]})
    with pytest.raises(h.ChatHistoryServiceError):
        h.get_chat_history_transcript_page(**SCOPE)


def test_stale_revision_or_withdrawn_scope_cannot_return_rows(db):
    original = db.chat_history.find_one(SCOPE)
    db.chat_history.update_one(SCOPE, {"$inc": {"transcript_revision": 1}})
    with pytest.raises(indexed.HistoryConflict):
        indexed.read_window(db.chat_history, SCOPE, original)
    original = db.chat_history.find_one(SCOPE)
    db.chat_history.update_one(SCOPE, {"$set": {"namespace": "#V#alice@moved"}})
    with pytest.raises(indexed.HistoryConflict):
        indexed.read_window(db.chat_history, SCOPE, original)


def test_legacy_replace_and_delete_cannot_orphan_indexed_entries(db):
    result = h.set_chat_history_for_session(**SCOPE, history=[])
    assert not result["matched"]
    receipt = h.delete_chat_history(**SCOPE)
    assert not receipt["canonical_absent"]
    assert db.chat_history.find_one(SCOPE)["transcript_count"] == 3
    assert "history" not in db.chat_history.find_one(SCOPE)


def test_namespace_fallback_cannot_claim_an_unbound_indexed_session(db):
    db.chat_history.update_one(SCOPE, {"$unset": {"namespace": ""}})
    assert h.get_chat_history_session_state(**SCOPE) is None
    assert not h.get_chat_history_transcript_page(**SCOPE)["found"]
    message = {"role": "user", "content": "wrong workspace", "turn_id": "new"}
    assert not h.append_message_to_history_once(**SCOPE, message=message)["matched"]
    with pytest.raises(h.ChatHistoryServiceError):
        h.add_message_to_history(
            **SCOPE, message=message, skip_rag_indexing=True, use_session_defaults=False
        )
    assert db.chat_history.count_documents({}) == 2
    assert db[indexed.ROWS].count_documents({}) == 6
    assert not db.chat_history.count_documents({"history": {"$exists": True}})


def test_search_backfill_skips_indexed_sessions_even_during_conversion(db, monkeypatch):
    original = db.chat_history.find_one(SCOPE)
    assert h.backfill_conversation_search_index(dry_run=False)["sessions_examined"] == 0
    assert db.chat_history.find_one(SCOPE) == original

    legacy = db.chat_history.insert_one(
        {
            **SCOPE,
            "session_id": "legacy",
            "history": [{"role": "user", "content": "old"}],
        }
    ).inserted_id
    update = db.chat_history.update_one

    def convert_then_update(query, change):
        update(
            {"_id": legacy},
            {"$unset": {"history": ""}, "$set": {"transcript_format": indexed.FORMAT}},
        )
        return update(query, change)

    monkeypatch.setattr(db.chat_history, "update_one", convert_then_update)
    result = h.backfill_conversation_search_index(dry_run=False)
    assert result["sessions_examined"] == 1 and result["sessions_updated"] == 0
    assert "conversation_search_text" not in db.chat_history.find_one({"_id": legacy})
