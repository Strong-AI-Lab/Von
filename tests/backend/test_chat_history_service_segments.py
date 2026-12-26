"""Unit tests for chat_history_service segment ordering/splitting.

These tests use a fake collection so they don't require Mongo.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Mapping
from unittest.mock import MagicMock, patch

from src.backend.services.blob_store import BlobRef
from src.backend.services.debug_payload_store import compact_debug_payload_for_storage


class _FakeCollection:
    def __init__(self, docs):
        self._docs = docs

    def _evaluate_expression(self, doc, expr):
        if isinstance(expr, str) and expr.startswith("$"):
            return doc.get(expr[1:])
        if isinstance(expr, dict) and "$ifNull" in expr:
            args = expr["$ifNull"]
            if isinstance(args, list) and len(args) == 2:
                value = self._evaluate_expression(doc, args[0])
                if value is not None:
                    return value
                return self._evaluate_expression(doc, args[1])
        return expr

    def _matches_query(self, doc, query):
        for key, value in query.items():
            if key == "$or":
                if not any(self._matches_query(doc, clause) for clause in value):
                    return False
                continue

            if isinstance(value, dict):
                if "$exists" in value:
                    exists = key in doc
                    if bool(value["$exists"]) != exists:
                        return False
                if "$eq" in value:
                    if doc.get(key) != value["$eq"]:
                        return False
                if "$in" in value:
                    if doc.get(key) not in value["$in"]:
                        return False
            else:
                if doc.get(key) != value:
                    return False
        return True

    def find_one(self, query, projection=None):
        for doc in self._docs:
            if not self._matches_query(doc, query):
                continue
            if isinstance(projection, dict):
                history_proj = projection.get("history")
                if isinstance(history_proj, dict) and "$slice" in history_proj:
                    slice_spec = history_proj["$slice"]
                    history = list(doc.get("history") or [])
                    if isinstance(slice_spec, list) and len(slice_spec) == 2:
                        start, count = slice_spec
                        history = history[start : start + count]
                    elif isinstance(slice_spec, int):
                        history = history[slice_spec:]
                    trimmed = dict(doc)
                    trimmed["history"] = history
                    return trimmed
            return doc
        return None

    def aggregate(self, pipeline):
        docs = list(self._docs)
        for stage in pipeline:
            if "$match" in stage:
                query = stage["$match"]
                docs = [doc for doc in docs if self._matches_query(doc, query)]
                continue
            if "$project" in stage:
                projection = stage["$project"]
                projected = []
                for doc in docs:
                    out = {}
                    for key, spec in projection.items():
                        if isinstance(spec, dict) and "$slice" in spec:
                            slice_spec = spec["$slice"]
                            history = list(doc.get("history") or [])
                            if isinstance(slice_spec, list):
                                if len(slice_spec) == 2:
                                    source, count = slice_spec
                                    source_value = self._evaluate_expression(doc, source)
                                    if isinstance(source_value, list):
                                        history = list(source_value)
                                        if isinstance(count, int):
                                            history = history[count:] if count < 0 else history[:count]
                                        else:
                                            history = []
                                    else:
                                        start, count = slice_spec
                                        if isinstance(start, int) and start < 0:
                                            start = len(history) + start
                                        history = history[start : start + count]
                                elif len(slice_spec) == 3:
                                    source, start, count = slice_spec
                                    source_value = self._evaluate_expression(doc, source)
                                    if isinstance(source_value, list):
                                        history = list(source_value)
                                    if isinstance(start, int) and start < 0:
                                        start = len(history) + start
                                    history = history[start : start + count]
                            elif isinstance(slice_spec, int):
                                history = history[slice_spec:]
                            out[key] = history
                            continue
                        if isinstance(spec, dict) and "$size" in spec:
                            target = self._evaluate_expression(doc, spec["$size"])
                            out[key] = len(target) if isinstance(target, list) else 0
                            continue
                        if spec in (1, True):
                            if key in doc:
                                out[key] = doc[key]
                            continue
                        if isinstance(spec, str) and spec.startswith("$"):
                            out[key] = doc.get(spec[1:])
                            continue
                        out[key] = spec
                    projected.append(out)
                docs = projected
                continue
        return iter(docs)


class _FakeBlobStore:
    def __init__(self) -> None:
        self.writes: list[dict[str, Any]] = []

    def put_bytes(
        self,
        key: str,
        data: bytes,
        *,
        content_type: str | None = None,
        metadata: Mapping[str, str] | None = None,
    ) -> BlobRef:
        self.writes.append({"key": key, "data": data, "metadata": dict(metadata or {})})
        return BlobRef(
            backend="local",
            key=key,
            uri=f"local://{key}",
            content_type=content_type,
            size_bytes=len(data),
            metadata=dict(metadata or {}),
        )

    def get_bytes(self, key: str) -> bytes:
        for write in self.writes:
            if write["key"] == key:
                return write["data"]
        raise KeyError(key)

    def exists(self, key: str) -> bool:
        return any(write["key"] == key for write in self.writes)

    def delete(self, key: str) -> None:
        self.writes = [write for write in self.writes if write["key"] != key]

    def list(self, prefix: str = "") -> list[str]:
        return [
            write["key"] for write in self.writes if write["key"].startswith(prefix)
        ]


class _CaptureAggregateCollection:
    def __init__(self) -> None:
        self.pipeline = None

    def aggregate(self, pipeline, **_kwargs):
        self.pipeline = pipeline
        return iter(
            [
                {
                    "history": [
                        {
                            "role": "assistant",
                            "content": "tail",
                            "timestamp": datetime(2026, 1, 1, tzinfo=timezone.utc),
                        }
                    ],
                    "history_length": 3,
                }
            ]
        )


def test_get_chat_history_segments_skips_empty_segments(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "updated_at": datetime(2025, 1, 1, tzinfo=timezone.utc),
            "history": [
                {"role": "system", "content": "__RESET__"},
                {
                    "role": "user",
                    "content": "hi",
                    "timestamp": datetime(2025, 1, 1, tzinfo=timezone.utc),
                },
                {"role": "system", "content": "__RESET__"},
                {"role": "system", "content": "__RESET__"},
                {
                    "role": "assistant",
                    "content": "ok",
                    "timestamp": datetime(2025, 1, 1, tzinfo=timezone.utc),
                },
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments_result = chat_history_service.get_chat_history_segments("#V#u", "s1")
    assert isinstance(segments_result, list)
    segments = segments_result

    # Should skip the leading empty segment and the double-reset empties.
    assert len(segments) == 2
    assert [m["content"] for m in segments[0]] == ["hi"]
    assert [m["content"] for m in segments[1]] == ["ok"]


def test_get_chat_history_segments_scopes_to_requested_session(monkeypatch):
    from src.backend.services import chat_history_service

    older = datetime(2025, 1, 1, 10, 0, tzinfo=timezone.utc)
    newer = datetime(2025, 1, 2, 10, 0, tzinfo=timezone.utc)

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s_old",
            "updated_at": newer,  # misleading: updated_at is newer
            "history": [
                {"role": "user", "content": "old", "timestamp": older},
            ],
        },
        {
            "_id": "2",
            "user_id": "#V#u",
            "session_id": "s_new",
            "updated_at": older,  # misleading: updated_at is older
            "history": [
                {"role": "user", "content": "new", "timestamp": newer},
            ],
        },
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments_result = chat_history_service.get_chat_history_segments("#V#u", "s_new")
    assert isinstance(segments_result, list)
    segments = segments_result

    assert len(segments) == 1
    assert segments[0][0]["content"] == "new"


def test_get_chat_history_segments_chunks_large_segments(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {"role": "user", "content": "m1"},
                {"role": "assistant", "content": "m2"},
                {"role": "user", "content": "m3"},
                {"role": "assistant", "content": "m4"},
                {"role": "user", "content": "m5"},
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments_result = chat_history_service.get_chat_history_segments(
        "#V#u", "s1", segment_size=2
    )
    assert isinstance(segments_result, list)
    segments = segments_result

    assert [len(segment) for segment in segments] == [2, 2, 1]
    assert [m["content"] for m in segments[0]] == ["m1", "m2"]
    assert [m["content"] for m in segments[1]] == ["m3", "m4"]
    assert [m["content"] for m in segments[2]] == ["m5"]


def test_get_chat_history_segments_strips_debug_when_requested(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {
                    "role": "assistant",
                    "content": "ok",
                    "turn_id": "a-req-history-identity",
                    "llm_debug_data": {"model": "demo"},
                }
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments_result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        include_locations=True,
        include_debug=False,
    )
    assert isinstance(segments_result, list)
    segments = segments_result

    assert len(segments) == 1
    assert len(segments[0]) == 1
    assert "llm_debug_data" not in segments[0][0]
    assert segments[0][0]["turn_id"] == "a-req-history-identity"


def test_get_chat_history_debug_entry_hydrates_blob_refs(monkeypatch):
    from src.backend.services import chat_history_service

    store = _FakeBlobStore()
    monkeypatch.setattr(
        "src.backend.services.blob_store.get_blob_store_from_env",
        lambda: store,
    )
    original_debug = {
        "request_id": "req-hydrate",
        "messages": [{"role": "tool", "content": "x" * 2000}],
    }
    compacted = compact_debug_payload_for_storage(
        original_debug,
        root_kind="chat_history.llm_debug_data",
        namespace="#V#u",
        request_id="req-hydrate",
        threshold_bytes=512,
    )
    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {
                    "role": "assistant",
                    "content": "ok",
                    "llm_debug_data": compacted.payload,
                }
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    debug = chat_history_service.get_chat_history_debug_entry(
        user_id="#V#u",
        session_id="s1",
        history_index=0,
    )

    assert debug == original_debug


def test_get_chat_history_telemetry_locator_projection_keeps_debug_payloads_out(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    class _CompactProjectionCollection:
        def __init__(self):
            self.pipeline = None
            self.aggregate_calls = 0

        def aggregate(self, pipeline):
            self.pipeline = pipeline
            self.aggregate_calls += 1
            return iter(
                [
                    {
                        "user_id": "#V#u",
                        "session_id": "s1",
                        "session_name": "Compact locator",
                        "namespace": "#V#u@org",
                        "conversation_situation_state": {
                            "available": True,
                            "revision": 4,
                            "updated_at": datetime(
                                2026, 7, 29, 9, 0, tzinfo=timezone.utc
                            ),
                        },
                        "conversation_observation_state": {
                            "retained_count": 2,
                            "total_count": 5,
                        },
                        "history": [
                            {
                                "role": "assistant",
                                "timestamp": "2026-07-28T00:00:00Z",
                                "llm_debug_data": {
                                    "request_id": "req-compact-locator",
                                    "turn_id": "turn-compact-locator",
                                    "timestamp_utc": "2026-07-28T00:00:00Z",
                                },
                            }
                        ],
                    }
                ]
            )

    collection = _CompactProjectionCollection()
    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **_kwargs: collection,
    )

    result = chat_history_service.get_chat_history_telemetry_locator_projection(
        "#V#u",
        "s1",
        namespace="#V#u@org",
    )

    assert result is not None
    assert result["history"][0]["llm_debug_data"] == {
        "request_id": "req-compact-locator",
        "turn_id": "turn-compact-locator",
        "timestamp_utc": "2026-07-28T00:00:00Z",
    }
    assert collection.pipeline is not None
    history_projection = collection.pipeline[-1]["$project"]["history"]
    projected_debug = history_projection["$map"]["in"]["llm_debug_data"]["$cond"][1]
    assert set(projected_debug) == {"request_id", "turn_id", "timestamp_utc"}
    assert result["conversation_situation_state"] == {
        "available": True,
        "revision": 4,
        "updated_at": "2026-07-29T09:00:00+00:00",
    }
    assert result["conversation_observation_state"] == {
        "schema_version": "conversation_observation_state.v1",
        "retained_count": 2,
        "total_count": 5,
        "omitted_count": 3,
        "retention_limit": 12,
    }
    assert "conversation_situation" not in result
    assert "conversation_observations" not in result
    compact_projection = collection.pipeline[-1]["$project"]
    assert "conversation_situation_state" in compact_projection
    assert "conversation_observation_state" in compact_projection
    assert "conversation_situation" not in compact_projection
    assert "conversation_observations" not in compact_projection
    assert collection.aggregate_calls == 1


def test_get_chat_history_segments_can_return_carried_state_with_empty_history_in_one_read(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    situation = {
        "text": "Waiting for a durable workflow outcome.",
        "revision": 2,
        "source": "adaptive_turn",
        "updated_by": "#V#u",
        "updated_at": datetime(2026, 7, 29, 9, 0, tzinfo=timezone.utc),
    }
    observations = [
        {
            "schema_version": "conversation_observation.v1",
            "observation_id": "late-effect-1",
            "kind": "late_terminal_effect",
            "terminal_status": "completed",
        }
    ]

    class _EmptyHistoryStateCollection:
        def __init__(self):
            self.aggregate_calls = 0
            self.pipeline = None

        def aggregate(self, pipeline, **_kwargs):
            self.aggregate_calls += 1
            self.pipeline = pipeline
            return iter(
                [
                    {
                        "history": [],
                        "history_length": 0,
                        "session_name": "Durable workflow follow-up",
                        "created_at": datetime(2026, 7, 29, 8, 0, tzinfo=timezone.utc),
                        "updated_at": datetime(2026, 7, 29, 9, 5, tzinfo=timezone.utc),
                        "conversation_situation": situation,
                        "conversation_observations": observations,
                        "conversation_observation_total": 3,
                    }
                ]
            )

        def find_one(self, *_args, **_kwargs):
            raise AssertionError("state must not require a second DB read")

    collection = _EmptyHistoryStateCollection()
    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **_kwargs: collection,
    )

    result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        history_tail_limit=100,
        return_meta=True,
        include_conversation_state=True,
    )

    assert isinstance(result, tuple)
    segments, meta = result
    assert segments == []
    assert meta["conversation_situation"]["text"] == situation["text"]
    assert meta["conversation_situation"]["revision"] == 2
    assert meta["session_name"] == "Durable workflow follow-up"
    assert meta["last_message_at"] == "2026-07-29T08:00:00+00:00"
    assert meta["created_at"] == "2026-07-29T08:00:00+00:00"
    assert meta["conversation_observations"] == observations
    assert meta["conversation_observation_state"] == {
        "schema_version": "conversation_observation_state.v1",
        "retained_count": 1,
        "total_count": 3,
        "omitted_count": 2,
        "retention_limit": 12,
    }
    projected = collection.pipeline[-1]["$project"]
    assert projected["conversation_situation"] == 1
    assert projected["session_name"] == 1
    assert projected["created_at"] == 1
    assert projected["updated_at"] == 1
    assert projected["conversation_observations"] == 1
    assert projected["conversation_observation_total"] == 1
    assert collection.aggregate_calls == 1


def test_get_chat_history_segments_projects_name_and_message_date_from_same_tail_read(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "session_name": "Mars project planning",
            "created_at": datetime(2026, 8, 20, 8, 0, tzinfo=timezone.utc),
            "updated_at": datetime(2026, 8, 21, 12, 0, tzinfo=timezone.utc),
            "history": [
                {
                    "role": "user",
                    "content": "Earlier",
                    "timestamp": datetime(2026, 8, 20, 9, 0, tzinfo=timezone.utc),
                },
                {
                    "role": "assistant",
                    "content": "Latest",
                    "timestamp": datetime(2026, 8, 21, 10, 30, tzinfo=timezone.utc),
                },
            ],
        }
    ]
    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **_kwargs: _FakeCollection(docs),
    )

    segments, meta = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        history_tail_limit=1,
        return_meta=True,
        include_conversation_state=True,
    )

    assert segments[0][0]["content"] == "Latest"
    assert meta["session_name"] == "Mars project planning"
    assert meta["last_message_at"] == "2026-08-21T10:30:00+00:00"
    assert meta["created_at"] == "2026-08-20T08:00:00+00:00"


def test_get_chat_history_segments_keeps_debug_blob_refs_compact_by_default(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    store = _FakeBlobStore()
    monkeypatch.setattr(
        "src.backend.services.blob_store.get_blob_store_from_env",
        lambda: store,
    )
    original_debug = {
        "request_id": "req-compact-history",
        "messages": [{"role": "tool", "content": "x" * 2000}],
    }
    compacted = compact_debug_payload_for_storage(
        original_debug,
        root_kind="chat_history.llm_debug_data",
        namespace="#V#u",
        request_id="req-compact-history",
        threshold_bytes=512,
    )
    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {
                    "role": "assistant",
                    "content": "ok",
                    "llm_debug_data": compacted.payload,
                }
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        include_locations=True,
        include_debug=True,
    )

    debug_data = segments[0][0]["llm_debug_data"]
    assert debug_data["messages"]["schema_version"] == "debug_payload_blob_ref.v1"


def test_add_message_to_history_offloads_large_content_and_get_chat_history_is_compact_by_default(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    store = _FakeBlobStore()
    mock_coll = MagicMock()

    monkeypatch.setenv("VON_DEBUG_PAYLOAD_BLOB_THRESHOLD_BYTES", "512")
    monkeypatch.setattr(
        "src.backend.services.blob_store.get_blob_store_from_env",
        lambda: store,
    )

    docs: list[dict[str, Any]] = []

    def _capture_update_one(*args, **kwargs):
        payload = args[1]["$push"]["history"]
        docs[:] = [
            {
                "_id": "history-1",
                "user_id": "#V#u",
                "session_id": "s1",
                "history": [payload],
            }
        ]
        return MagicMock()

    mock_coll.update_one.side_effect = _capture_update_one

    def _get_collection(*args, **kwargs):
        if kwargs.get("read_only"):
            return _FakeCollection(docs)
        return mock_coll

    with (
        patch(
            "src.backend.services.chat_history_service.get_chat_history_collection_service",
            side_effect=_get_collection,
        ),
        patch(
            "src.backend.services.chat_history_service.get_session_context",
            return_value={"namespace": "#V#u"},
        ),
        patch("src.backend.services.chat_history_service.get_rag_service", None),
    ):
        large_content = "x" * 5000
        chat_history_service.add_message_to_history(
            user_id="#V#u",
            session_id="s1",
            message={"role": "assistant", "content": large_content},
        )

        stored_entry = docs[0]["history"][0]
        assert isinstance(stored_entry["content"], dict)
        assert stored_entry["content"]["schema_version"] == "debug_payload_blob_ref.v1"

        compact_history = chat_history_service.get_chat_history(
            user_id="#V#u",
            session_id="s1",
        )
        hydrated_history = chat_history_service.get_chat_history(
            user_id="#V#u",
            session_id="s1",
            hydrate_blob_refs=True,
        )

    assert compact_history[0]["content"]["schema_version"] == "debug_payload_blob_ref.v1"
    assert hydrated_history[0]["content"] == large_content


def test_agent_test_skips_episode_critique_memory_scheduling(monkeypatch):
    from src.backend.services import chat_history_service

    monkeypatch.setenv("VON_AGENT_TEST_INSTANCE", "1")
    projection = MagicMock(return_value={"updated": True})
    episode_scheduler = MagicMock(side_effect=AssertionError("should not run"))
    monkeypatch.setattr(
        chat_history_service,
        "upsert_turn_execution_record_projection",
        projection,
    )
    monkeypatch.setattr(
        chat_history_service,
        "schedule_episode_critique_memory_from_turn",
        episode_scheduler,
    )

    chat_history_service._upsert_turn_execution_projection_for_message(
        message={"role": "assistant", "content": "done"},
        llm_debug_data={
            "turn_execution_record": {"request_id": "agent-test-turn"},
        },
        user_id="#V#u",
        session_id="s1",
        namespace="#V#u",
        org_id=None,
    )

    projection.assert_called_once()
    episode_scheduler.assert_not_called()


def test_get_chat_history_segments_reports_truncation(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {"role": "user", "content": "m1"},
                {"role": "assistant", "content": "m2"},
                {"role": "user", "content": "m3"},
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        history_tail_limit=2,
        return_meta=True,
    )
    assert isinstance(result, tuple)
    segments, meta = result

    assert isinstance(segments, list)
    assert meta["history_truncated"] is True


def test_get_chat_history_segments_handles_missing_history_field_with_tail_limit(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        history_tail_limit=25,
        return_meta=True,
    )

    assert result == ([], {"history_truncated": False})


def test_get_chat_history_segments_offsets_locations_with_tail_limit(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {"role": "user", "content": "m1"},
                {"role": "assistant", "content": "m2"},
                {"role": "user", "content": "m3"},
                {"role": "assistant", "content": "m4"},
                {"role": "user", "content": "m5"},
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    segments_result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        include_locations=True,
        history_tail_limit=2,
    )
    assert isinstance(segments_result, list)
    segments = segments_result

    assert len(segments) == 1
    assert [m["content"] for m in segments[0]] == ["m4", "m5"]
    assert [m["history_location"]["history_index"] for m in segments[0]] == [3, 4]


def test_get_chat_history_debug_entry_returns_payload(monkeypatch):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "1",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {"role": "user", "content": "hello"},
                {"role": "assistant", "content": "ok", "llm_debug_data": {"model": "demo"}},
            ],
        }
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    debug_data = chat_history_service.get_chat_history_debug_entry(
        user_id="#V#u",
        session_id="s1",
        history_index=1,
    )

    assert debug_data == {"model": "demo"}


def test_get_chat_history_prefers_exact_namespace_document_over_legacy_fallback(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "legacy",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [{"role": "assistant", "content": "legacy"}],
        },
        {
            "_id": "exact",
            "user_id": "#V#u",
            "session_id": "s1",
            "namespace": "#V#u@org",
            "history": [{"role": "assistant", "content": "exact"}],
        },
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    history = chat_history_service.get_chat_history(
        "#V#u",
        "s1",
        namespace="#V#u@org",
    )

    assert [entry["content"] for entry in history] == ["exact"]


def test_get_chat_history_debug_entry_prefers_exact_namespace_document_over_legacy_fallback(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    docs = [
        {
            "_id": "legacy",
            "user_id": "#V#u",
            "session_id": "s1",
            "history": [
                {
                    "role": "assistant",
                    "content": "legacy",
                    "llm_debug_data": {"model": "legacy-model"},
                }
            ],
        },
        {
            "_id": "exact",
            "user_id": "#V#u",
            "session_id": "s1",
            "namespace": "#V#u@org",
            "history": [
                {
                    "role": "assistant",
                    "content": "exact",
                    "llm_debug_data": {"model": "exact-model"},
                }
            ],
        },
    ]

    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: _FakeCollection(docs),
    )

    debug_data = chat_history_service.get_chat_history_debug_entry(
        user_id="#V#u",
        session_id="s1",
        history_index=0,
        namespace="#V#u@org",
    )

    assert debug_data == {"model": "exact-model"}


def test_get_chat_history_segments_strips_debug_payload_in_mongo_tail_projection(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    collection = _CaptureAggregateCollection()
    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: collection,
    )

    segments_result = chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        namespace="#V#u@org",
        include_locations=True,
        include_debug=False,
        history_tail_limit=1,
        return_meta=True,
    )

    assert collection.pipeline is not None
    projection = collection.pipeline[1]["$project"]
    history_projection = projection["history"]
    assert "$map" in history_projection
    mapped_entry = history_projection["$map"]["in"]
    assert "llm_debug_data" in str(mapped_entry)

    segments, meta = segments_result
    assert meta["history_truncated"] is True
    assert segments[0][0]["content"] == "tail"


def test_get_chat_history_segments_keeps_debug_projection_when_requested(
    monkeypatch,
):
    from src.backend.services import chat_history_service

    collection = _CaptureAggregateCollection()
    monkeypatch.setattr(
        chat_history_service,
        "get_chat_history_collection_service",
        lambda **kwargs: collection,
    )

    chat_history_service.get_chat_history_segments(
        "#V#u",
        "s1",
        namespace="#V#u@org",
        include_locations=True,
        include_debug=True,
        history_tail_limit=1,
    )

    assert collection.pipeline is not None
    projection = collection.pipeline[1]["$project"]
    assert "$slice" in projection["history"]


def test_split_history_preserves_bounded_execution_summary_without_debug():
    from src.backend.services import chat_history_service

    summary = {
        "schema_version": "history_llm_execution_summary.v1",
        "llm_interaction": {
            "calls": [
                {
                    "model": "gpt-5.6-luna",
                    "provider": "openai",
                    "transport": {"credential_source": "primary"},
                }
            ]
        },
    }
    segments = chat_history_service._split_history_into_segments_with_locations(
        [
            {
                "role": "assistant",
                "content": "Done",
                "llm_execution_summary": summary,
                "llm_debug_data": {"messages": ["private"]},
            }
        ],
        session_id="session-summary",
        include_debug=False,
    )

    assert segments[0][0]["llm_execution_summary"] == summary
    assert "llm_debug_data" not in segments[0][0]
