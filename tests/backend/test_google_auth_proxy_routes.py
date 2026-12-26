from __future__ import annotations

import time

import pytest
from flask import Flask

from src.backend.server.routes import auth_routes


class _ProxyAwareGoogleAuthService:
    canonical_origin = "https://spark.example.test"
    redirect_uri = "https://spark.example.test/von/api/auth/google/callback"

    def __init__(self) -> None:
        self.exchanged_url: str | None = None

    def request_host_matches_canonical_origin(self, host: str) -> bool:
        return host.casefold() == "spark.example.test"

    def allows_dynamic_host(self, host: str) -> bool:
        del host
        return False

    def get_authorization_url(self) -> tuple[str, str]:
        return (
            "https://accounts.google.test/o/oauth2/auth?state=proxy-state",
            "proxy-state",
        )

    def canonicalise_authorization_response_url(self, request_url: str) -> str:
        if request_url.startswith("http://spark.example.test/"):
            return request_url.replace(
                "http://spark.example.test/",
                "https://spark.example.test/",
                1,
            )
        return request_url

    def exchange_code_for_tokens(
        self, authorization_response_url: str
    ) -> dict[str, str]:
        self.exchanged_url = authorization_response_url
        return {"email": "user@example.test", "name": "Example User"}


@pytest.fixture
def app_client(monkeypatch: pytest.MonkeyPatch):
    app = Flask(__name__)
    app.secret_key = "proxy-oauth-test-secret"
    app.config["TESTING"] = True
    app.register_blueprint(auth_routes.auth_bp, url_prefix="/von")
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_ID", "synthetic-client")
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_SECRET", "synthetic-secret")
    service = _ProxyAwareGoogleAuthService()
    auth_routes._set_google_auth_service(service)
    auth_routes._oauth_states.clear()
    monkeypatch.setattr(
        auth_routes,
        "find_user_concept_by_login_email",
        lambda email: {
            "concept_id": "#V#example_user",
        },
    )

    with app.test_client() as client:
        yield client, service

    auth_routes._set_google_auth_service(None)
    auth_routes._oauth_states.clear()


def test_login_accepts_internal_http_for_exact_configured_proxy_host(
    app_client,
) -> None:
    client, _ = app_client

    response = client.get(
        "/von/api/auth/google/login",
        base_url="http://spark.example.test",
    )

    assert response.status_code == 302
    assert response.headers["Location"].startswith("https://accounts.google.test/")


def test_login_rejects_a_different_proxy_host(app_client) -> None:
    client, _ = app_client

    response = client.get(
        "/von/api/auth/google/login",
        base_url="http://other.example.test",
    )

    assert response.status_code == 400
    assert b"Host Mismatch Detected" in response.data


def test_callback_exchanges_using_configured_external_https_url(app_client) -> None:
    client, service = app_client
    auth_routes._oauth_states["proxy-state"] = {
        "timestamp": time.time(),
        "used": False,
    }

    response = client.get(
        "/von/api/auth/google/callback?code=abc&state=proxy-state",
        base_url="http://spark.example.test",
    )

    assert response.status_code == 302
    assert service.exchanged_url == (
        "https://spark.example.test/von/api/auth/google/callback"
        "?code=abc&state=proxy-state"
    )


def test_callback_rejects_an_email_without_explicit_login_binding(
    monkeypatch: pytest.MonkeyPatch,
    app_client,
) -> None:
    client, _ = app_client
    monkeypatch.setattr(
        auth_routes,
        "find_user_concept_by_login_email",
        lambda _email: None,
    )
    auth_routes._oauth_states["proxy-state"] = {
        "timestamp": time.time(),
        "used": False,
    }

    response = client.get(
        "/von/api/auth/google/callback?code=abc&state=proxy-state",
        base_url="http://spark.example.test",
    )

    assert response.status_code == 403
    assert response.get_json()["error_code"] == "von_login_email_not_authorised"
    with client.session_transaction() as flask_session:
        assert "user_concept_id" not in flask_session
        assert "user_email" not in flask_session


@pytest.mark.parametrize("present", [None, "CLIENT_ID", "CLIENT_SECRET"])
def test_google_sign_in_missing_configuration_stays_local(monkeypatch, present):
    app = Flask(__name__)
    app.secret_key = "synthetic-secret-for-local-session"
    app.register_blueprint(auth_routes.auth_bp, url_prefix="/von")
    monkeypatch.setattr(auth_routes, "_google_auth_service", None)
    monkeypatch.setattr(auth_routes, "_oauth_states", {})
    monkeypatch.setenv(
        "GOOGLE_OAUTH_REDIRECT_URI", "http://localhost/von/api/auth/google/callback"
    )
    for name in ("CLIENT_ID", "CLIENT_SECRET"):
        monkeypatch.delenv(f"GOOGLE_OAUTH_{name}_FILE", raising=False)
        monkeypatch.setenv(
            f"GOOGLE_OAUTH_{name}", "synthetic-config-marker" if name == present else ""
        )
    client = app.test_client()
    status = client.get("/von/api/auth/status")
    start = client.get("/von/api/auth/google/login")
    assert start.status_code == 503 and not start.location
    assert status.json["google_sign_in_configured"] is False
    assert status.json["authenticated"] is False
    for result in (status, start):
        assert "synthetic-config-marker" not in result.text
        assert "CLIENT_" not in result.text
    with client.session_transaction() as state:
        assert "oauth_state" not in state
    assert not auth_routes._oauth_states


def test_google_configuration_recovers_after_file_setup(monkeypatch, tmp_path):
    from urllib.parse import parse_qs, urlsplit

    app = Flask(__name__)
    app.secret_key = "synthetic-secret-for-local-session"
    app.register_blueprint(auth_routes.auth_bp, url_prefix="/von")
    monkeypatch.setattr(auth_routes, "_google_auth_service", None)
    monkeypatch.setattr(auth_routes, "_oauth_states", {})
    monkeypatch.delenv("OAUTHLIB_INSECURE_TRANSPORT", raising=False)
    redirect = "https://example.test/von/api/auth/google/callback"
    monkeypatch.setenv("GOOGLE_OAUTH_REDIRECT_URI", redirect)
    for name in ("CLIENT_ID", "CLIENT_SECRET"):
        monkeypatch.delenv(f"GOOGLE_OAUTH_{name}", raising=False)
        monkeypatch.setenv(f"GOOGLE_OAUTH_{name}_FILE", str(tmp_path / name))
    client = app.test_client()
    status = "/von/api/auth/status"
    login = "/von/api/auth/google/login"
    assert client.get(status).json["google_sign_in_configured"] is False
    # An out-of-date popup must not cache an unconfigured client before setup.
    assert client.get("/von/api/auth/google/callback").status_code == 400
    assert auth_routes._google_auth_service is None
    (tmp_path / "CLIENT_ID").write_text("synthetic-client-id")
    secret = tmp_path / "CLIENT_SECRET"
    secret.write_bytes(b"\xff")
    assert client.get(login).status_code == 503
    assert auth_routes._google_auth_service is None
    secret.write_text("synthetic-client-secret")
    available = client.get(status)
    assert available.json["google_sign_in_configured"] is True
    assert (
        "synthetic-client" not in available.text and str(tmp_path) not in available.text
    )
    start = client.get(login, base_url="https://example.test")
    assert start.status_code == 302
    assert "synthetic-client-secret" not in start.location
    destination = urlsplit(start.location)
    assert destination.hostname == "accounts.google.com"
    params = parse_qs(destination.query)
    assert params["client_id"] == ["synthetic-client-id"]
    assert params["redirect_uri"] == [redirect]
    assert params["state"][0] in auth_routes._oauth_states

    # If a setting disappears mid-login, consume the state without exchanging.
    secret.write_text("")
    callback = "/von/api/auth/google/callback"
    args = {"state": params["state"][0], "code": "fixture"}
    for expected in (503, 400):
        response = client.get(
            callback, base_url="https://example.test", query_string=args
        )
        assert response.status_code == expected
    assert not auth_routes._oauth_states
