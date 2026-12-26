"""Keyword reads under revision changes and real MongoDB text indexes."""

import os
from urllib.parse import urlsplit
from uuid import uuid4

import mongomock
import pytest
from pymongo import MongoClient

from src.backend.services import indexed_transcript as storage

SCOPE = {"user_id": "#V#reader", "namespace": "#V#reader@lab", "session_id": "trial"}


def insert_parent(db):
    return db.chat_history.insert_one(
        {
            **SCOPE,
            "transcript_format": storage.FORMAT,
            "transcript_count": 3,
            "transcript_revision": 6,
            "conversation_search_title": "telescope",
        }
    ).inserted_id


@pytest.mark.parametrize("change", ["revision", "move", "out_of_bounds"])
def test_search_rejects_uncommitted_or_changed_hits(monkeypatch, change):
    db = mongomock.MongoClient().test
    sid = insert_parent(db)

    def concurrent_change(pipeline, **kwargs):
        assert pipeline[0]["$match"]["session"] == {"$in": [sid]}
        if change == "revision":
            db.chat_history.update_one(SCOPE, {"$inc": {"transcript_revision": 1}})
        if change == "move":
            db.chat_history.update_one(
                SCOPE, {"$set": {"namespace": "#V#reader@other"}}
            )
        yield {
            "_id": sid,
            "hit": {
                "position": 3 if change == "out_of_bounds" else 0,
                "message": {"role": "user"},
                "text": "telescope",
                "score": 1,
            },
        }

    monkeypatch.setattr(db[storage.ROWS], "aggregate", concurrent_change)
    with pytest.raises(storage.HistoryConflict):
        storage._message_hits(db.chat_history, SCOPE, {"$search": "telescope"}, 10)


@pytest.fixture
def real_db():
    uri = os.environ.get("VON_TRANSCRIPT_TEST_MONGO_URI")
    if not uri:
        pytest.skip(
            "Set VON_TRANSCRIPT_TEST_MONGO_URI to a disposable loopback replica set"
        )
    url = urlsplit(uri)
    assert url.scheme == "mongodb" and url.hostname == "127.0.0.1"
    assert url.username is None and "," not in url.netloc
    with MongoClient(uri, serverSelectionTimeoutMS=5000) as client:
        assert client.admin.command("hello").get("setName")
        assert all(host == "127.0.0.1" for host, _ in client.nodes)
        db = client["test_transcript_search_" + uuid4().hex]
        try:
            db.chat_history.create_index(
                [
                    ("conversation_search_title", "text"),
                    ("conversation_search_text", "text"),
                ]
            )
            db[storage.ROWS].create_index([("search_segment.text", "text")])
            yield db
        finally:
            client.drop_database(db.name)


def test_real_text_index_filters_stale_and_hidden_segments(real_db):
    db = real_db
    sid = insert_parent(db)
    for pos, role, term in (
        (0, "user", "telescope"),
        (1, "assistant", "telescope"),
        (2, "tool", "secret"),
    ):
        db[storage.ROWS].insert_one(
            {
                "session": sid,
                "position": pos,
                "message": {"content": term, "turn_id": str(pos), "role": role},
                "search_segment": {"text": term, "source_locator": {"debug": "hidden"}},
            }
        )

    def find(term, **scope):
        return storage.lexical_candidates(
            db.chat_history,
            {**SCOPE, **scope, "$text": {"$search": term}},
            {
                "session_id": 1,
                "conversation_search_title": 1,
                "score": {"$meta": "textScore"},
            },
            10,
        )

    (row,) = find("telescope")
    assert row["conversation_search_title"] == "telescope"
    (segment,) = row["conversation_search_segments"]
    assert segment["source_locator"] == {
        "role": "user",
        "message_id": "0",
        "history_index": 0,
    }
    assert not find("secret")
    assert not find("telescope", user_id="#V#peer")
    assert not find("telescope", namespace="#V#reader@other")
    db[storage.ROWS].update_many(
        {"session": sid}, {"$set": {"message.content": "edited"}}
    )
    db.chat_history.update_one(SCOPE, {"$set": {"conversation_search_text": ["stale"]}})
    assert not find("telescope")
    assert not find("stale")
