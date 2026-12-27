"""Local installation gates, tested without starting services or using host data."""

import json
import os
import secrets
import subprocess
from pathlib import Path
from uuid import uuid4

import pytest
from flask import Flask, session

if os.name != "posix":
    pytest.skip("The local launcher runs in Linux containers", allow_module_level=True)

from scripts.local_home import launch, owner, web
from src.backend.server.tab_routes import install_tab_routes
from src.backend.server.utils_flask import create_flask_app


def test_private_volume_identity_is_stable_and_typed(tmp_path):
    state = launch.identity(tmp_path)
    assert launch.identity(tmp_path) == state
    other = tmp_path / "other"
    other.mkdir()
    assert launch.identity(other)["home"] != state["home"]
    for change in (
        {"version": True},
        {"version": 2},
        {"product": "foreign"},
        {"password": "invalid"},
        {"home": "not a uuid"},
    ):
        (tmp_path / "home.json").write_text(json.dumps({**state, **change}))
        with pytest.raises((RuntimeError, ValueError)):
            launch.identity(tmp_path)


def test_never_adopt_unmarked_data(tmp_path):
    sentinel = tmp_path / "WiredTiger"
    sentinel.write_bytes(b"existing")
    with pytest.raises(RuntimeError):
        launch.identity(tmp_path)
    assert list(tmp_path.iterdir()) == [sentinel]
    assert sentinel.read_bytes() == b"existing"


def test_missing_or_mismatched_storage_blocks_start_before_spawn(tmp_path, monkeypatch):
    monkeypatch.setattr(launch, "STATE", tmp_path)
    state = launch.identity(tmp_path)
    (tmp_path / "ready").write_text(state["home"])
    marker = tmp_path / "files" / launch.MARKER
    marker.parent.mkdir(parents=True)
    for home in [str(uuid4()), state["home"]]:
        marker.write_text(home)
        with pytest.raises(RuntimeError):
            launch.database(lambda *a: pytest.fail("unexpected process"), state)
        assert marker.read_text() == home
    (tmp_path / "ready").unlink()
    (tmp_path / "owner.hash").touch()
    with pytest.raises(RuntimeError):
        launch.database(lambda *a: pytest.fail("unexpected process"), state)


def test_owner_claim_rejects_weak_and_repeat(tmp_path):
    path = tmp_path / "owner.hash"
    with pytest.raises(ValueError):
        owner.claim("too short", path)
    password = secrets.token_hex(24)
    owner.claim(password, path)
    digest = path.read_text()
    assert password not in digest
    with pytest.raises(FileExistsError):
        owner.claim(secrets.token_hex(24), path)
    assert digest == path.read_text()


def test_terminal_claim_signed_owner_and_form_boundaries(tmp_path):
    app = Flask(__name__)
    app.secret_key = secrets.token_bytes(32)
    actor = "#V#local_" + uuid4().hex
    email = "local@example.invalid"
    account = {"concept_id": "#V#wrong"}
    path = tmp_path / "owner.hash"
    web.install(
        app, actor, email, lambda supplied: account if supplied == email else None, path
    )

    @app.route("/von/papers", methods=["GET", "POST"])
    def papers():
        return session["user_concept_id"]

    base = f"http://127.0.0.1:{web.PORT}"
    client = app.test_client()
    password = secrets.token_hex(18)

    def login(value=password, origin=base):
        return client.post(
            web.LOGIN,
            base_url=base,
            headers={"Origin": origin},
            data={"password": value, "user_concept_id": "#V#other"},
        )

    assert client.get("/local/ready", base_url=base).status_code == 204
    assert client.get("/local/ready", base_url="http://foreign.test").status_code == 400
    assert (
        client.get(
            "/von/papers", base_url=base, headers={"X-User-Concept-Id": actor}
        ).location
        == web.LOGIN
    )
    assert login().status_code == 503
    owner.claim(password, path)
    assert login(origin="null").status_code == 403
    assert login(origin="https://foreign.test").status_code == 403
    assert login("wrong passphrase").status_code == 401
    assert login().status_code == 403
    account["concept_id"] = actor
    assert login().status_code == 303
    assert client.get("/von/papers", base_url=base).text == actor
    assert client.get("/von/api/auth/google/login", base_url=base).status_code == 403
    for site in ("cross-site", "same-site", "same-origin"):
        response = client.post(
            "/von/papers",
            base_url=base,
            headers={"Origin": "null", "Sec-Fetch-Site": site},
        )
        assert response.status_code == (200 if site == "same-origin" else 403)
    app.secret_key = secrets.token_bytes(32)
    assert client.get("/von/papers", base_url=base).location == web.LOGIN
    for _ in range(3):
        assert login("wrong passphrase").status_code == 401
    assert login().status_code == 429


def test_interactive_routes_do_not_install_local_login(isolated_window_session_db):
    app = create_flask_app(list, lambda *a: pytest.fail("model call"))
    install_tab_routes(app)
    client = app.test_client()
    assert client.get(web.LOGIN).status_code == 404
    assert not app.config["INTERNAL_MCP_GATEWAY"].enabled
    for path in ("/von/", "/settings", "/concept_tab"):
        assert client.get(path).status_code == 200


@pytest.mark.parametrize(
    "engine,allowed",
    [
        ("linux 27.5.1", False),
        ("linux unknown", False),
        ("windows 28.0.1", False),
        ("linux 28.0.0", True),
        ("linux 29.9.2", True),
    ],
)
def test_local_engine_checked_before_compose_up(tmp_path, engine, allowed):
    docker = tmp_path / "docker"
    docker.write_text("""#!/bin/sh
case "$1 $2" in
    "context inspect") echo unix:///test ;;
    "info --format") echo "$ENGINE" ;;
    "compose version") exit 0 ;;
    *) echo "compose operation" ;;
esac
""")
    docker.chmod(0o700)
    result = subprocess.run(
        ["/bin/sh", str(Path(__file__).resolve().parents[2] / "local")],
        env={"PATH": str(tmp_path) + ":/usr/bin:/bin", "ENGINE": engine},
        capture_output=True,
        text=True,
        check=False,
    )
    assert (result.returncode == 0) == allowed
    assert ("compose operation" in result.stdout) == allowed


def test_research_catalogue_upgrade_is_owner_bound_and_resumable(monkeypatch):
    from scripts.local_home import catalogue

    client = pytest.importorskip("mongomock").MongoClient()
    db = client.local_home
    actor = "#V#home_owner"
    for home in (db, client.other):
        home.local_profile.insert_one({"_id": "owner", "actor": actor})
    attempts = []

    def publish():
        attempts.append(True)
        if len(attempts) == 1:
            raise RuntimeError("Interrupted")
        return ["#V#research_workflow"]

    monkeypatch.setattr(catalogue, "publish_research_workflows", publish)
    for home, who in [(client.other, actor), (db, "#V#other")]:
        with pytest.raises(RuntimeError, match="verified local home owner"):
            catalogue.install_research_catalogue(home, who)
    assert not attempts
    with pytest.raises(RuntimeError, match="Interrupted"):
        catalogue.install_research_catalogue(db, actor)
    assert catalogue.CATALOGUE not in db.local_profile.find_one()
    catalogue.install_research_catalogue(db, actor)
    assert db.local_profile.find_one()[catalogue.CATALOGUE] == ["#V#research_workflow"]
    catalogue.install_research_catalogue(db, actor)
    assert len(attempts) == 2
