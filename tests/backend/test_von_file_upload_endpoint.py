import hashlib
import io
import urllib.parse
from typing import Any

import pytest
from flask import Flask

from src.backend.security.visibility_predicates import (
    CANONICAL_SPECIFIC_TO_USER_PREDICATE,
)


class _FakeStore:
    def __init__(self, blob_ref_cls):
        self._blob_ref_cls = blob_ref_cls
        self.last_put = None
        self._bytes_by_key = {}
        self.deleted_keys: list[str] = []

    def put_bytes(self, key, data, content_type=None, metadata=None):
        self.last_put = {
            "key": key,
            "data": data,
            "content_type": content_type,
            "metadata": metadata,
        }
        self._bytes_by_key[key] = bytes(data)
        return self._blob_ref_cls(
            backend="local",
            key=key,
            uri=f"local://{key}",
            content_type=content_type,
            size_bytes=len(data),
            metadata=metadata or {},
        )

    def get_bytes(self, key):
        if key not in self._bytes_by_key:
            raise FileNotFoundError(key)
        return self._bytes_by_key[key]

    def delete(self, key):
        self.deleted_keys.append(key)
        self._bytes_by_key.pop(key, None)


@pytest.fixture()
def app(monkeypatch):
    from src.backend.server.routes.von_routes import von_bp
    from src.backend.services.blob_store import BlobRef

    flask_app = Flask(__name__)
    flask_app.secret_key = "test-secret"
    flask_app.register_blueprint(von_bp, url_prefix="/von")

    fake_store = _FakeStore(BlobRef)
    monkeypatch.setattr(
        "src.backend.services.blob_store.get_blob_store_from_env",
        lambda: fake_store,
    )

    # Avoid touching the database: keep an in-memory concept table.
    concept_docs: dict[str, dict[str, Any]] = {
        "#V#computer_file_copy": {
            "concept_id": "#V#computer_file_copy",
            "relationships": {"is_a_type_of": ["#V#thing"]},
        },
        "#V#store_of_information": {"concept_id": "#V#store_of_information"},
    }

    def fake_find_one(query, projection=None):
        concept_id = (query or {}).get("concept_id")
        if not concept_id:
            return None
        return concept_docs.get(concept_id)

    monkeypatch.setattr(
        "src.backend.db.repositories.concepts_repository.ConceptsRepository.find_one",
        fake_find_one,
    )

    updates = []

    def fake_update_one(filter_doc: dict[str, Any], update_doc: dict[str, Any]):
        updates.append((filter_doc, update_doc))

        concept_id = (filter_doc or {}).get("concept_id")
        if concept_id and concept_id in concept_docs and isinstance(update_doc, dict):
            set_doc: dict[str, Any] = {}
            raw_set = update_doc.get("$set")
            if isinstance(raw_set, dict):
                set_doc = dict(raw_set)
            for key, value in set_doc.items():
                if key == f"relationships.{CANONICAL_SPECIFIC_TO_USER_PREDICATE}":
                    doc: dict[str, Any] = concept_docs.get(concept_id) or {
                        "concept_id": concept_id
                    }
                    rel: dict[str, Any] = {}
                    raw_rel = doc.get("relationships")
                    if isinstance(raw_rel, dict):
                        rel = dict(raw_rel)
                    rel[CANONICAL_SPECIFIC_TO_USER_PREDICATE] = value
                    doc["relationships"] = rel
                    concept_docs[concept_id] = doc
                else:
                    doc: dict[str, Any] = concept_docs.get(concept_id) or {
                        "concept_id": concept_id
                    }
                    doc[key] = value
                    concept_docs[concept_id] = doc

        return None

    monkeypatch.setattr(
        "src.backend.db.repositories.concepts_repository.ConceptsRepository.update_one",
        fake_update_one,
    )

    created = []

    def fake_create_concept(**kwargs):
        created.append(kwargs)
        concept_id = kwargs.get("concept_id")
        if concept_id:
            relationships = {}
            if kwargs.get("visibility_scope_mode") == "user_only_default":
                relationships[CANONICAL_SPECIFIC_TO_USER_PREDICATE] = [
                    kwargs["created_by_concept_id"]
                ]
            concept_docs[concept_id] = {
                "concept_id": concept_id,
                "name": kwargs.get("name") or kwargs.get("concept_id"),
                "relationships": relationships,
            }
        return {"success": True, "concept": {"concept_id": kwargs.get("concept_id")}}

    monkeypatch.setattr(
        "src.backend.services.concept_service.create_concept",
        fake_create_concept,
    )

    def fake_delete_concept(concept_id):
        return concept_docs.pop(str(concept_id), None) is not None

    monkeypatch.setattr(
        "src.backend.services.concept_service.delete_concept",
        fake_delete_concept,
    )

    upserts = []
    text_values = {}

    def fake_upsert_text_for_concept(
        subject_concept_id,
        predicate,
        text,
        lang="en",
        provenance=None,
        context=None,
    ):
        upserts.append(
            {
                "subject_concept_id": subject_concept_id,
                "predicate": predicate,
                "text": text,
                "lang": lang,
            }
        )
        text_values[(subject_concept_id, predicate)] = [str(text)]
        return {"relation_id": "test", "text": text, "lang": lang}

    monkeypatch.setattr(
        "src.backend.services.text_value_service.upsert_text_for_concept",
        fake_upsert_text_for_concept,
    )

    def fake_get_texts_for_concept(
        subject_concept_id, predicate=None, lang=None, limit=50
    ):
        if not predicate:
            return []
        values = text_values.get((subject_concept_id, predicate), [])
        results = []
        for v in values[: max(0, int(limit or 0) or 0)]:
            results.append({"text": v, "predicate": predicate, "lang": lang or "en-NZ"})
        return results

    monkeypatch.setattr(
        "src.backend.services.text_value_service.get_texts_for_concept",
        fake_get_texts_for_concept,
    )

    history_calls = []

    def fake_add_message_to_history(
        user_id, session_id, message, llm_debug_data=None, **scope
    ):
        history_calls.append(
            {
                "user_id": user_id,
                "session_id": session_id,
                "message": message,
                "llm_debug_data": llm_debug_data,
                "scope": scope,
            }
        )

    monkeypatch.setattr(
        "src.backend.server.routes.von_routes.chat_history_service.add_message_to_history",
        fake_add_message_to_history,
    )

    workflow_launch_calls = []

    def fake_maybe_launch_file_copy_uploaded_workflow(**kwargs):
        workflow_launch_calls.append(kwargs)
        return {
            "success": True,
            "triggered": True,
            "event_type": "file_copy.uploaded",
            "workflow_id": "#V#file_copy_upload_handler_workflow",
            "reason": "created_new_instance",
            "instance_id": "test-instance-1",
        }

    monkeypatch.setattr(
        "src.backend.services.workflow_event_integration_service.maybe_launch_file_copy_uploaded_workflow",
        fake_maybe_launch_file_copy_uploaded_workflow,
    )

    flask_app.config["TEST_TEXT_VALUES"] = text_values
    flask_app.config["TEST_FAKE_STORE"] = fake_store
    flask_app.config["TEST_CREATED"] = created
    flask_app.config["TEST_UPSERTS"] = upserts
    flask_app.config["TEST_UPDATES"] = updates
    flask_app.config["TEST_HISTORY_CALLS"] = history_calls
    flask_app.config["TEST_WORKFLOW_LAUNCH_CALLS"] = workflow_launch_calls
    flask_app.config["TEST_CONCEPT_DOCS"] = concept_docs
    return flask_app


def test_upload_requires_user_session(app):
    client = app.test_client()

    resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(b"hello"), "hello.txt")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 401
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"] == "missing_user_context"


def test_upload_does_not_bootstrap_missing_global_file_copy_type(app):
    client = app.test_client()
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"
    app.config["TEST_CONCEPT_DOCS"].pop("#V#computer_file_copy")

    response = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(b"hello"), "hello.txt")},
        content_type="multipart/form-data",
    )

    assert response.status_code == 503
    assert response.get_json()["error"] == "file_copy_type_not_provisioned"
    assert app.config["TEST_FAKE_STORE"].last_put is None
    assert app.config["TEST_CREATED"] == []


def test_upload_stores_bytes_and_registers_concept(app):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    payload = b"hello world"
    expected_sha256 = hashlib.sha256(payload).hexdigest()

    resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "notes.txt")},
        content_type="multipart/form-data",
    )
    assert resp.status_code == 200

    body = resp.get_json()
    assert body["success"] is True
    assert body["chat_history_recorded"] is True
    assert body["workflow_event_launch"]["success"] is True
    assert body["workflow_event_launch"]["event_type"] == "file_copy.uploaded"
    assert body["uploaded"]["type_concept_id"] == "#V#computer_file_copy"
    assert body["uploaded"]["sha256"] == expected_sha256
    assert body["uploaded"]["original_filename"] == "notes.txt"

    fake_store = app.config["TEST_FAKE_STORE"]
    assert fake_store.last_put is not None
    assert fake_store.last_put["metadata"]["sha256"] == expected_sha256
    assert fake_store.last_put["key"].startswith(f"uploads/user/{expected_sha256}/")
    assert fake_store.last_put["key"].endswith("notes.txt")

    created = app.config["TEST_CREATED"]
    assert len(created) == 1
    assert created[0]["create_as_instance"] is True
    assert created[0]["parent_concept_ids"] == ["#V#computer_file_copy"]

    upserts = app.config["TEST_UPSERTS"]
    predicates = {u["predicate"] for u in upserts}
    assert "#V#has_blob_uri" in predicates
    assert "#V#has_blob_key" in predicates
    assert "#V#has_blob_backend" in predicates
    assert "#V#has_original_filename" in predicates
    assert "#V#has_sha256" in predicates
    assert "#V#has_size_bytes" in predicates
    assert "#V#has_upload_timestamp" in predicates

    history_calls = app.config["TEST_HISTORY_CALLS"]
    assert len(history_calls) == 2
    assert history_calls[0]["user_id"] == "#V#user"
    assert history_calls[0]["session_id"] == "test-session"
    assert history_calls[0]["message"]["role"] == "user"
    assert "[UPLOAD]" in history_calls[0]["message"]["content"]

    assert history_calls[1]["message"]["role"] == "assistant"
    assistant_text = history_calls[1]["message"]["content"]
    assert "File copy concept:" in assistant_text
    assert "Blob URI:" in assistant_text
    assert "local://" in assistant_text
    assert expected_sha256 in assistant_text

    workflow_calls = app.config["TEST_WORKFLOW_LAUNCH_CALLS"]
    assert len(workflow_calls) == 1
    assert workflow_calls[0]["file_copy_concept_id"] == body["uploaded"]["concept_id"]
    assert workflow_calls[0]["uploaded_by_concept_id"] == "#V#user"


def test_download_round_trip_and_access_control(app):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    payload = b"hello download"

    upload_resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "download.txt")},
        content_type="multipart/form-data",
    )
    assert upload_resp.status_code == 200
    uploaded = upload_resp.get_json()["uploaded"]
    concept_id = uploaded["concept_id"]

    encoded = urllib.parse.quote(concept_id, safe="")
    download_resp = client.get(f"/von/api/files/{encoded}/download")
    assert download_resp.status_code == 200
    assert download_resp.data == payload
    assert "attachment" in (download_resp.headers.get("Content-Disposition") or "")

    # Different user should not be able to fetch (return 404 to avoid leakage).
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#other_user"
        sess["session_id"] = "test-session"

    denied_resp = client.get(f"/von/api/files/{encoded}/download")
    assert denied_resp.status_code == 404


def test_upload_returns_error_when_blob_store_fails(app, monkeypatch):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    fake_store = app.config["TEST_FAKE_STORE"]

    def boom(*args, **kwargs):
        raise RuntimeError("swift is down")

    monkeypatch.setattr(fake_store, "put_bytes", boom)

    resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(b"hello"), "hello.txt")},
        content_type="multipart/form-data",
    )

    assert resp.status_code == 502
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"] == "blob_store_upload_failed"

    created = app.config["TEST_CREATED"]
    assert created == []
    workflow_calls = app.config["TEST_WORKFLOW_LAUNCH_CALLS"]
    assert workflow_calls == []


@pytest.mark.parametrize(
    "filename,content_type",
    [
        ("report.md", "application/octet-stream"),
        ("report", "text/markdown"),
    ],
)
def test_markdown_preview_round_trip_and_denial(app, filename, content_type):
    client = app.test_client()
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
    payload = b"# Report\n\n| A | B |\n|---|---|\n| one | two |\n\n<script>alert(1)</script>\n\n[Bad](javascript:alert(1))"
    uploaded = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), filename, content_type)},
    ).get_json()["uploaded"]
    encoded = urllib.parse.quote(uploaded["concept_id"], safe="")
    url = f"/von/api/files/{encoded}/preview"
    response = client.get(url)
    assert response.status_code == 200
    assert response.mimetype == "text/html"
    assert b"<h1>Report</h1>" in response.data
    assert b"<table>" in response.data
    assert b"<script>" not in response.data
    assert b"javascript:" not in response.data
    assert b"Download original" in response.data
    assert response.headers["Cache-Control"] == "no-store"
    assert "default-src 'none'" in response.headers["Content-Security-Policy"]
    assert "sandbox " in response.headers["Content-Security-Policy"]
    assert client.get(f"/von/api/files/{encoded}/download").data == payload
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#other_user"
    denied = client.get(url)
    assert denied.status_code == 404
    assert b"<h1>Report</h1>" not in denied.data
    with client.session_transaction() as sess:
        sess.clear()
    assert client.get(url).status_code == 401


@pytest.mark.parametrize(
    "filename,payload,status,message",
    [
        ("report.pdf", b"%PDF-example", 415, b"Markdown files only"),
        ("report.md", b"\xff", 415, b"not UTF-8"),
        ("report.md", b"x" * (2 * 1024 * 1024 + 1), 413, b"too large"),
        ("report.md", b"", 200, b"This file is empty"),
    ],
    ids=["unsupported", "invalid-utf8", "oversized", "empty"],
)
def test_preview_recoverable_outcomes(app, filename, payload, status, message):
    client = app.test_client()
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
    uploaded = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload or b" "), filename)},
    ).get_json()["uploaded"]
    if not payload:
        store = app.config["TEST_FAKE_STORE"]
        # Empty historical files have matching metadata. A truncated upload does not.
        store._bytes_by_key[store.last_put["key"]] = b""
        values = app.config["TEST_TEXT_VALUES"]
        values[(uploaded["concept_id"], "#V#has_sha256")] = [hashlib.sha256(b"").hexdigest()]
        values[(uploaded["concept_id"], "#V#has_size_bytes")] = ["0"]
    encoded = urllib.parse.quote(uploaded["concept_id"], safe="")
    response = client.get(f"/von/api/files/{encoded}/preview")
    assert response.status_code == status
    assert message in response.data
    assert b"Download original" in response.data


@pytest.mark.parametrize("replacement", [b"", b"b"])
def test_changed_bytes_do_not_preview_or_download(app, replacement):
    client = app.test_client()
    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
    uploaded = client.post(
        "/von/api/files/upload", data={"file": (io.BytesIO(b"a"), "file.md")}
    ).get_json()["uploaded"]
    store = app.config["TEST_FAKE_STORE"]
    store._bytes_by_key[store.last_put["key"]] = replacement
    encoded = urllib.parse.quote(uploaded["concept_id"], safe="")
    for action in ("preview", "download"):
        assert client.get(f"/von/api/files/{encoded}/{action}").status_code == 404


def test_upload_returns_error_when_blob_store_initialisation_fails(app, monkeypatch):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    def boom():
        raise ValueError(
            "OpenStack cloud was not found for OS_CLOUD='catalystcloud'. Available clouds: ['envvars']."
        )

    monkeypatch.setattr("src.backend.services.blob_store.get_blob_store_from_env", boom)

    resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(b"hello"), "hello.txt")},
        content_type="multipart/form-data",
    )

    assert resp.status_code == 502
    body = resp.get_json()
    assert body["success"] is False
    assert body["error"] == "blob_store_upload_failed"
    assert "Blob store initialisation failed" in body["message"]
    assert "OS_CLOUD" in body["message"]


def test_file_copy_delete_removes_blob_and_concept(app):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    payload = b"delete me"
    upload_resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "delete.txt")},
        content_type="multipart/form-data",
    )
    assert upload_resp.status_code == 200
    uploaded = upload_resp.get_json()["uploaded"]
    concept_id = uploaded["concept_id"]

    encoded = urllib.parse.quote(concept_id, safe="")
    delete_resp = client.delete(
        f"/von/api/files/{encoded}",
        json={"confirm_phrase": "DELETE FILE"},
    )
    assert delete_resp.status_code == 200
    body = delete_resp.get_json()
    assert body["success"] is True
    assert body["blob_deleted"] is True
    assert body["concept_deleted"] is True

    fake_store = app.config["TEST_FAKE_STORE"]
    assert fake_store.deleted_keys
    assert fake_store.deleted_keys[-1].endswith("delete.txt")

    concept_docs = app.config["TEST_CONCEPT_DOCS"]
    assert concept_id not in concept_docs


def test_file_copy_delete_requires_confirmation_phrase(app):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    payload = b"confirm me"
    upload_resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "confirm.txt")},
        content_type="multipart/form-data",
    )
    assert upload_resp.status_code == 200
    concept_id = upload_resp.get_json()["uploaded"]["concept_id"]

    encoded = urllib.parse.quote(concept_id, safe="")
    delete_resp = client.delete(
        f"/von/api/files/{encoded}",
        json={"confirm_phrase": "WRONG"},
    )
    assert delete_resp.status_code == 400
    body = delete_resp.get_json()
    assert body["error"] == "confirmation_required"
    assert body["expected_confirm_phrase"] == "DELETE FILE"

    concept_docs = app.config["TEST_CONCEPT_DOCS"]
    assert concept_id in concept_docs


def test_file_copy_delete_reports_blob_failure_without_deleting_concept(
    app, monkeypatch
):
    client = app.test_client()

    with client.session_transaction() as sess:
        sess["user_concept_id"] = "#V#user"
        sess["session_id"] = "test-session"

    payload = b"blob failure"
    upload_resp = client.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "blobfail.txt")},
        content_type="multipart/form-data",
    )
    assert upload_resp.status_code == 200
    concept_id = upload_resp.get_json()["uploaded"]["concept_id"]

    fake_store = app.config["TEST_FAKE_STORE"]

    def boom(_key):
        raise RuntimeError("swift unavailable")

    monkeypatch.setattr(fake_store, "delete", boom)

    encoded = urllib.parse.quote(concept_id, safe="")
    delete_resp = client.delete(
        f"/von/api/files/{encoded}",
        json={"confirm_phrase": "DELETE FILE"},
    )
    assert delete_resp.status_code == 502
    body = delete_resp.get_json()
    assert body["success"] is False
    assert body["error"] == "blob_delete_failed"
    assert body["concept_deleted"] is False
    assert body["blob_deleted"] is False

    concept_docs = app.config["TEST_CONCEPT_DOCS"]
    assert concept_id in concept_docs


def test_private_attachments_require_bound_actor(app, monkeypatch):
    """A valid person identifier alone must never grant attachment access."""
    from src.backend.security import access_control

    owner = app.test_client()
    with owner.session_transaction() as state:
        state["user_concept_id"] = "#V#reader"
    payload = b"# Draft observations"
    result = owner.post(
        "/von/api/files/upload",
        data={"file": (io.BytesIO(payload), "paper.md")},
    )
    assert result.status_code == 200
    identifier = urllib.parse.quote(result.json["uploaded"]["concept_id"], safe="")
    path = f"/von/api/files/{identifier}"
    guest = app.test_client()
    lookups = []

    def validate(candidate):
        lookups.append(candidate)
        return candidate if candidate == "#V#reader" else None

    monkeypatch.setattr(access_control, "_validate_person_concept", validate)
    for header in ("X-User-Client-ID", "X-User-Concept-ID"):
        headers = {header: "#V#reader"}
        for location in (
            path + "/download",
            path + "/preview",
            "/von/api/images/example/original",
        ):
            response = guest.get(location, headers=headers)
            assert response.status_code == 401
            assert payload not in response.data
        for suffix in ("", "/chunk"):
            source = "/von/api/otter-archive/artifacts/fixture" + suffix
            assert guest.get(source, headers=headers).status_code == 404
        for upload in ("/von/api/files/upload", "/von/api/images/upload"):
            assert guest.post(upload, headers=headers).status_code == 401
        assert (
            guest.delete(
                path, json={"confirm_phrase": "DELETE FILE"}, headers=headers
            ).status_code
            == 401
        )
    assert lookups == []
    assert owner.get(path + "/download").data == payload

    peer = app.test_client()
    with peer.session_transaction() as state:
        state["user_concept_id"] = "#V#peer"
    for suffix in ("/download", "/preview"):
        hidden = peer.get(path + suffix, headers={"X-User-Concept-ID": "#V#reader"})
        missing = peer.get("/von/api/files/missing" + suffix)
        assert hidden.status_code == missing.status_code == 404
        assert hidden.json == missing.json


def test_upload_uses_window_scope_before_any_blob_write(
    app, isolated_window_session_db, monkeypatch
):
    import mongomock

    from src.backend.db.mongo_client import get_db
    from src.backend.services import shared_conversation_service as shares
    from src.backend.services import window_session_context_service as windows

    assert isinstance(get_db().client, mongomock.MongoClient)
    owner = "#V#reader"
    client = app.test_client()
    with client.session_transaction() as state:
        state.update(
            user_concept_id=owner,
            session_id="other",
            organisation_concept_id="#V#lab",
            namespace="#V#reader@lab",
            role_in_org="member",
        )

    def upload(window):
        return client.post(
            "/von/api/files/upload",
            headers={"X-Von-Window-Session": window},
            data={
                "file": (io.BytesIO(b"synthetic"), "research.txt"),
                "session_id": "other",
            },
        )

    windows.clear_window_organisation("peer-tab", "#V#peer", "#V#peer")
    assert upload("peer-tab").status_code == upload("unknown-tab").status_code == 409
    windows.clear_window_organisation("reader-tab", owner, owner)
    windows.set_window_chat_session("reader-tab", "reading", owner)
    invitation = shares.create_invite(
        session_id="reading",
        inviter_user_id=owner,
        invitee_user_id="#V#peer",
        organisation_concept_id="#V#lab",
    )["invite"]
    assert upload("reader-tab").status_code == 409
    shares.respond_to_invite(
        invite_id=invitation["invite_id"], user_concept_id="#V#peer", action="accept"
    )
    assert upload("reader-tab").status_code == 409
    windows.set_window_chat_session("reader-tab", "private", owner)
    with monkeypatch.context() as context:
        context.setattr(shares, "_get_collection", lambda: None)
        assert upload("reader-tab").status_code == 503
    assert app.config["TEST_FAKE_STORE"].last_put is None
    assert app.config["TEST_CREATED"] == []
    assert upload("reader-tab").status_code == 200
    assert (
        app.config["TEST_WORKFLOW_LAUNCH_CALLS"][0]["organisation_concept_id"] is None
    )
    calls = app.config["TEST_HISTORY_CALLS"]
    assert len(calls) == 2
    for call in calls:
        assert call["session_id"] == "private"
        scope = call["scope"]
        assert scope["namespace"] == owner and scope["organisation_concept_id"] is None
        assert scope["role_in_org"] is None and not scope["use_session_defaults"]
