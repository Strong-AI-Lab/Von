"""Tests for soft-missing behaviour on the Vontology node content route.

The chat UI may probe many historical concept IDs which no longer exist.
For that use-case, the route supports `soft=1` to return 200 (not 404) with a
structured `not_found` marker.
"""

from __future__ import annotations

import types

import pytest


@pytest.mark.parametrize("name_predicate", ["#V#hasName", "hasName", None])
def test_raw_task_metadata_uses_name_aliases_and_preserves_link_identity(
    app_client, monkeypatch, name_predicate
):
    from src.backend.server.routes import vontology_routes as routes
    from src.backend.services import vontology_concept_stats_service as stats

    _, client = app_client
    task_id = "#V#task_agent_opaque_identifier"
    title = "Implement slideable desktop conversation tray"
    stored_names = [{"name": title, "language": "en-NZ", "type": "NL"}]
    monkeypatch.setattr(
        routes,
        "get_vontology_node_content",
        lambda *a, **k: {
            "concept_id": task_id,
            "display_name": "Task Agent Opaque Identifier",
            "kind": "individual",
            "raw_doc": {
                "concept_id": task_id,
                "names": stored_names if name_predicate is None else [],
                "relationships": {"is_an_instance_of": ["#V#task_specification"]},
            },
        },
    )
    monkeypatch.setattr(stats, "get_vontology_concept_stats", lambda *a, **k: {})
    calls = []

    def read_names(ids, **kwargs):
        calls.append((ids, kwargs))
        assert set(kwargs["predicates"]) == {"hasName", "#V#hasName"}
        return {
            task_id: [
                {
                    "text": title,
                    "lang": "en-NZ",
                    "predicate": name_predicate,
                    "context": {},
                }
            ]
            if name_predicate
            else []
        }

    monkeypatch.setattr(routes, "get_texts_for_concepts", read_names)
    response = client.get(
        "/vontology/api/vontology/node_content",
        query_string={"identifier": task_id, "raw_only": "1"},
    )
    payload = response.get_json()
    assert response.status_code == 200
    assert payload["concept_id"] == payload["raw_doc"]["concept_id"] == task_id
    assert payload["raw_doc"]["names"][0]["name"] == title
    if name_predicate:
        assert payload["display_name"] == title
    assert len(calls) == 1


@pytest.fixture
def app_client(monkeypatch):
    # Stub Google auth deps pulled in by utils_flask -> auth_routes imports.
    import sys

    fake_flow_module = types.ModuleType("google_auth_oauthlib.flow")

    class _DummyFlow:
        def __init__(self, *args, **kwargs):
            self.credentials = types.SimpleNamespace(id_token="dummy-token")
            self.redirect_uri = kwargs.get("redirect_uri")
            self.client_config = {"web": {"redirect_uris": [self.redirect_uri]}}

        @classmethod
        def from_client_config(cls, *args, **kwargs):
            return cls(**kwargs)

        def authorization_url(self, *args, **kwargs):
            return "https://auth.example", "state-token"

        def fetch_token(self, *args, **kwargs):
            return None

    fake_flow_module.Flow = _DummyFlow  # type: ignore[attr-defined]
    sys.modules["google_auth_oauthlib"] = types.ModuleType("google_auth_oauthlib")
    sys.modules["google_auth_oauthlib"].flow = fake_flow_module  # type: ignore[attr-defined]
    sys.modules["google_auth_oauthlib.flow"] = fake_flow_module

    fake_id_token_module = types.ModuleType("google.oauth2.id_token")
    fake_id_token_module.verify_oauth2_token = lambda *args, **kwargs: {  # type: ignore[attr-defined]
        "sub": "dummy-user"
    }

    fake_credentials_module = types.ModuleType("google.oauth2.credentials")

    class _DummyCredentials:
        def __init__(self, id_token: str = "dummy-token"):
            self.id_token = id_token

    fake_credentials_module.Credentials = _DummyCredentials  # type: ignore[attr-defined]

    fake_service_account_module = types.ModuleType("google.oauth2.service_account")

    class _DummyServiceAccountCredentials:
        def __init__(self, *args, **kwargs):
            self.project_id = kwargs.get("project_id")

    fake_service_account_module.Credentials = _DummyServiceAccountCredentials  # type: ignore[attr-defined]

    fake_oauth2_package = types.ModuleType("google.oauth2")
    fake_oauth2_package.id_token = fake_id_token_module  # type: ignore[attr-defined]
    fake_oauth2_package.credentials = fake_credentials_module  # type: ignore[attr-defined]
    fake_oauth2_package.service_account = fake_service_account_module  # type: ignore[attr-defined]

    sys.modules["google.oauth2"] = fake_oauth2_package
    sys.modules["google.oauth2.id_token"] = fake_id_token_module
    sys.modules["google.oauth2.credentials"] = fake_credentials_module
    sys.modules["google.oauth2.service_account"] = fake_service_account_module

    import src.backend.server.utils_flask as utils_flask

    monkeypatch.setattr(utils_flask, "ensure_monitor_started", lambda: None)
    monkeypatch.setattr(
        utils_flask,
        "prompt_concept_health_status",
        lambda: {"available": True, "source_field": "stub"},
    )

    app = utils_flask.create_flask_app(
        list_models_func=lambda: ["dummy-model"],
        generate_func=lambda prompt, context, model: "ok",
    )
    app.config["TESTING"] = True

    with app.test_client() as client:
        yield app, client


def test_node_content_default_returns_404_for_missing_concept(app_client, monkeypatch):
    _, client = app_client

    def _fake_get(_identifier: str, **_kwargs):
        return {"error": "Concept '#V#missing' not found in MongoDB."}

    monkeypatch.setattr(
        "src.backend.server.routes.vontology_routes.get_vontology_node_content",
        _fake_get,
    )

    resp = client.get("/vontology/api/vontology/node_content?identifier=%23V%23missing")

    assert resp.status_code == 404
    payload = resp.get_json()
    assert payload["error"] == "Concept '#V#missing' not found in MongoDB."
    assert payload.get("not_found") is None


def test_node_content_soft_returns_200_with_not_found_marker(app_client, monkeypatch):
    _, client = app_client

    calls = []

    def _fake_get(_identifier: str, **kwargs):
        calls.append((_identifier, kwargs))
        return {"error": "Concept '#V#missing' not found in MongoDB."}

    monkeypatch.setattr(
        "src.backend.server.routes.vontology_routes.get_vontology_node_content",
        _fake_get,
    )

    resp = client.get(
        "/vontology/api/vontology/node_content?identifier=%23V%23missing&soft=1&raw_only=1"
    )

    assert resp.status_code == 200
    payload = resp.get_json()
    assert payload["error"] == "Concept '#V#missing' not found in MongoDB."
    assert payload["not_found"] is True
    assert calls == [
        ("#V#missing", {"resolve_display_name": False}),
    ]


@pytest.mark.parametrize(
    ("url", "status"),
    [
        ("/api/concepts/%23V%23hidden_article", 404),
        ("/vontology/api/vontology/node_content?identifier=%23V%23hidden_article", 404),
        ("/vontology/api/vontology/node_content?identifier=%23V%23hidden_article&soft=1&raw_only=1", 200),
    ],
)
def test_hidden_concept_reads_match_missing(url, status, isolated_window_session_db):
    import mongomock
    from flask import Flask

    from src.backend.db.mongo_client import get_db
    from src.backend.server.routes.concept_routes import concept_bp
    from src.backend.server.routes.vontology_routes import vontology_bp

    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    app = Flask(__name__)
    app.secret_key = "test-only"
    app.register_blueprint(concept_bp, url_prefix="/api/concepts")
    app.register_blueprint(vontology_bp, url_prefix="/vontology/api/vontology")
    client = app.test_client()
    with client.session_transaction() as session:
        session.update(user_concept_id="#V#peer", auth_provider="browser_test_fixture")
    missing = client.get(url)
    assert missing.status_code == status
    db.concepts.insert_one({
        "concept_id": "#V#hidden_article",
        "relationships": {"#V#specific_to_user": ["#V#owner"]},
    })
    hidden = client.get(url)
    assert hidden.status_code == status
    assert hidden.get_json() == missing.get_json()
