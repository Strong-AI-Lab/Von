"""Public login, account change and workspace switching with a fake OAuth provider."""

import json
import secrets
from urllib.parse import parse_qs, urlsplit

import mongomock
import pytest
from bs4 import BeautifulSoup

from src.backend.db.mongo_client import get_db
from src.backend.security.access_control import AccessEvaluator
from src.backend.server.routes import auth_routes
from src.backend.server.utils_flask import create_flask_app
from src.backend.services.von_user_authentication_service import bind_von_login_email
from src.backend.services.ontology_publication_authority_service import (
    resolve_live_semantic_roles,
)
from src.backend.services.organisation_membership_service import (
    create_organisation_membership,
)


def bind_researcher(db, slug):
    """Use pre-existing synthetic accounts. Never run operator provisioning."""
    assert isinstance(db.client, mongomock.MongoClient)
    actor = "#V#" + slug
    db.concepts.update_one(
        {"concept_id": actor},
        {"$setOnInsert": {"name": slug, "relationships": {}}},
        upsert=True,
    )
    assert bind_von_login_email(
        user_concept_id=actor, email=slug + "@example.test"
    )["read_back_user_concept_id"] == actor


class SyntheticGoogle:
    canonical_origin = "https://example.test"
    redirect_uri = canonical_origin + "/von/api/auth/google/callback"

    def request_host_matches_canonical_origin(self, host):
        return host == "example.test"

    def allows_dynamic_host(self, host):
        return False

    def get_authorization_url(self):
        state = secrets.token_hex(16)
        return f"https://accounts.example.test/login?state={state}", state

    def canonicalise_authorization_response_url(self, url):
        return url

    def exchange_code_for_tokens(self, url):
        return {"email": self.email, "name": "Fixture reader"}


@pytest.fixture
def login_site(isolated_window_session_db, monkeypatch):
    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    monkeypatch.setenv("VON_AGENT_TEST_INSTANCE", "1")
    monkeypatch.setenv("VON_INTERNAL_MCP_ENABLE", "0")
    monkeypatch.setenv("VON_EXPERT_TABS_ENABLED", "0")
    monkeypatch.setenv("VON_CHAT_PROMPT_DISPATCHER_ENABLE", "0")
    monkeypatch.setenv("FLASK_SECRET_KEY", secrets.token_hex(32))
    monkeypatch.setenv("FLASK_SESSION_COOKIE_SECURE", "1")

    def unexpected_generation(*args, **kwargs):
        pytest.fail("Unexpected model call")

    app = create_flask_app(list, unexpected_generation)
    app.config.update(
        TESTING=True, SERVER_NAME="example.test", PREFERRED_URL_SCHEME="https"
    )
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_ID", "synthetic-client")
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_SECRET", "synthetic-secret")
    service = SyntheticGoogle()
    monkeypatch.setattr(auth_routes, "_get_google_auth_service", lambda: service)
    monkeypatch.setattr(auth_routes, "_oauth_states", {})
    page = "/von/papers"

    def login(client, slug, *, denied=False):
        service.email = slug + "@example.test"
        start = client.get("/von/api/auth/google/login")
        assert start.status_code == 302
        state = parse_qs(urlsplit(start.location).query)["state"][0]
        reply = client.get(
            "/von/api/auth/google/callback",
            query_string={"state": state, "code": "fixture"},
        )
        if denied:
            assert reply.status_code == 403 and client.get(page).status_code == 401
            return
        assert reply.status_code == 302, reply.data
        token = parse_qs(urlsplit(reply.location).query)["token"][0]
        exchange = client.post("/von/api/auth/exchange-token", json={"token": token})
        assert exchange.status_code == 200, exchange.data
        return exchange.json["user"]["concept_id"]

    def form(client):
        response = client.get(page)
        assert response.status_code == 200
        return BeautifulSoup(response.data, "html.parser").select_one('[name="csrf"]')[
            "value"
        ]

    def search(client):
        return client.post(
            page,
            data={"action": "search", "query": "field notebook", "csrf": form(client)},
        )

    return db, app, login, form, search


def test_my_papers_navigation_without_expert_tabs(login_site):
    _, app, _, _, _ = login_site
    assert not app.config["INTERNAL_MCP_GATEWAY"].enabled
    client = app.test_client()
    response = client.get("/", follow_redirects=True)
    assert response.status_code == 200 and response.request.path == "/von/"
    shell = BeautifulSoup(response.data, "html.parser")
    assert not shell.select_one('[data-tab="vontologyTab"]')
    link = shell.select_one("a.private-papers-link")
    assert link["href"] == "/von/papers"
    assert client.get(link["href"]).status_code == 401
    settings = shell.select_one("#settingsFrame")["data-src"]
    assert settings == "/settings"
    assert client.get(settings).status_code == 200
    concept_tab = client.get("/concept_tab")
    assert (
        concept_tab.status_code == 200 and b"refreshConceptButton" in concept_tab.data
    )
    script = shell.select_one('script[src$="/js/main.js"]')["src"]
    assert script.startswith("/static/build/")
    assert client.get(script).status_code == 200


@pytest.mark.parametrize("window", [False, True])
def test_login_and_private_library(login_site, monkeypatch, window):
    db, app, login, form, search = login_site
    page = "/von/papers"
    for slug in ("lab", "owner", "peer"):
        db.concepts.insert_one(
            {"concept_id": "#V#" + slug, "name": slug, "relationships": {}}
        )
    for slug in ("owner", "peer"):
        create_organisation_membership("#V#" + slug, "#V#lab", "member")

    def switch(client, org, code=200):
        response = client.post(
            "/von/api/session/set_organisation",
            json={"organisation_concept_id": org},
            headers=({"X-Von-Window-Session": "synthetic-window"} if window else {}),
        )
        assert response.status_code == code, response.data
        if org and code == 200:
            assert response.json["role"] == "member"

    login(app.test_client(), "owner", denied=True)
    for slug in ("owner", "peer"):
        bind_researcher(db, slug)
    login(app.test_client(), "unknown", denied=True)
    owner = app.test_client()
    assert login(owner, "owner") == "#V#owner"
    switch(owner, None)
    marker = "Unpublished synthetic field notebook " + secrets.token_hex(6)
    data = {
        "csrf": form(owner),
        "action": "save",
        "kind": "citation",
        "reference": marker,
    }
    assert owner.post(page, data=data).status_code == 200
    switch(owner, "lab")
    assert marker in owner.get(page).text
    switch(owner, "other", 403)
    switch(owner, None)
    assert marker in owner.get(page).text
    reopened = app.test_client()
    assert login(reopened, "owner") == "#V#owner"
    first_open = reopened.get(page)
    assert marker in first_open.text
    # A late response must not replace another signed-in account's cookie.
    assert "Set-Cookie" not in first_open.headers
    assert marker in search(reopened).text
    assert reopened.post("/von/api/auth/logout").status_code == 200
    assert reopened.get(page).status_code == 401
    assert reopened.post(page, data=data).status_code == 401
    assert login(owner, "peer") == "#V#peer"
    assert owner.post(page, data=data).status_code == 403
    assert marker not in owner.get(page).text
    assert marker not in search(owner).text
    assert db.private_papers.count_documents({}) == 1


@pytest.mark.parametrize("indexed", [False, True])
def test_researcher_chat_reopen(login_site, monkeypatch, indexed):
    """Generate in Personal, then reopen from a fresh login and window."""
    from src.backend.languagemodels.llm_interface import OllamaClient
    from src.backend.languagemodels.structured_tool_calling.types import LLMResponse
    from src.backend.workflows.durable import registry_factory

    db, app, login, _, _ = login_site
    assert db.concepts.count_documents({}) == 0
    monkeypatch.setenv("VON_INTERNAL_MCP_ENABLE", "0")
    monkeypatch.setattr(
        registry_factory, "_launch_deferred_registry_work", lambda **kwargs: None
    )
    for slug in ("author", "peer"):
        bind_researcher(db, slug)
    base = "/von/api/session/"

    def switch(client, headers, org=None):
        response = client.post(
            base + "set_organisation",
            json={"organisation_concept_id": org},
            headers=headers,
        )
        assert response.status_code == 200

    owner = app.test_client()
    actor = login(owner, "author")
    headers = {"X-Von-Window-Session": "researcher-first-tab"}
    switch(owner, headers)
    new = owner.post(
        base + "create_chat_session",
        json={"session_name": "Research notebook"},
        headers=headers,
    )
    assert new.status_code == 200
    sid = new.json["session_id"]
    marker = secrets.token_hex(8)
    question = f"Repeat this synthetic observation label exactly: {marker}"
    answer = f"Observation label {marker}"
    calls = []

    def respond(self, prompt, available_tools, **kwargs):
        calls.append(kwargs.get("model"))
        return LLMResponse(text_response=answer if marker in prompt else "No label")

    monkeypatch.setattr(OllamaClient, "generate_with_tools", respond)
    response = owner.post(
        "/von/generate",
        json={
            "conversation_session_id": sid,
            "prompt": question,
            "model": "fixture-model",
            "model_provider": "ollama",
        },
        headers=headers,
    )
    assert response.status_code == 200 and response.json["response"] == answer
    assert calls == ["fixture-model"]
    if indexed:
        # Simulate another compatible writer converting the same session
        # between browser visits, retaining the original signed-in turns.
        parent = db.chat_history.find_one({"session_id": sid})
        assert parent["user_id"] == actor
        for position, entry in enumerate(parent["history"]):
            db.conversation_transcript_messages.insert_one(
                {"session": parent["_id"], "position": position, "message": entry}
            )
        db.chat_history.update_one(
            {"_id": parent["_id"]},
            {
                "$unset": {"history": ""},
                "$set": {
                    "transcript_format": "indexed_messages.v1",
                    "transcript_count": len(parent["history"]),
                    "transcript_message_count": len(parent["history"]),
                    "transcript_revision": 1,
                },
            },
        )
    assert owner.post("/von/api/auth/logout").status_code == 200
    reopened = app.test_client()
    assert login(reopened, "author") == actor
    again = {"X-Von-Window-Session": "researcher-reopened-tab"}
    switch(reopened, again)
    url = "/von/history?include_debug=false&session_id="
    sessions = "/von/history/sessions"
    listed = reopened.get(sessions, headers=again)
    assert sid in [s["session_id"] for s in listed.json["sessions"]]
    for reply in (
        reopened.post(
            base + "set_chat_session", json={"session_id": sid}, headers=again
        ),
        reopened.get(url + sid, headers=again),
    ):
        assert reply.status_code == 200
        assert [
            (m["role"], m["content"])
            for m in reply.json["history"]
            if m["role"] in ("user", "assistant")
        ] == [("user", question), ("assistant", answer)]

    def check_denied(client, headers):
        listed = client.get(sessions, headers=headers)
        assert (
            listed.status_code == 200
            and sid not in listed.text
            and marker not in listed.text
        )
        hidden = client.get(url + sid, headers=headers)
        missing = client.get(url + secrets.token_hex(16), headers=headers)
        assert hidden.status_code == missing.status_code == 403
        assert hidden.json == missing.json and marker not in hidden.text
        denied, absent = (
            client.post(
                base + "set_chat_session",
                json={"session_id": key, "user_id": actor},
                headers=headers,
            )
            for key in (sid, secrets.token_hex(16))
        )
        assert denied.status_code == absent.status_code == 404
        assert denied.json == absent.json and marker not in denied.text

    peer = app.test_client()
    assert login(peer, "peer") != actor
    check_denied(peer, {"X-User-Concept-ID": actor})
    db.concepts.insert_one({"concept_id": "#V#lab", "name": "lab", "relationships": {}})
    create_organisation_membership(actor, "#V#lab", "member")
    switch(reopened, again, "#V#lab")
    check_denied(reopened, again)
    switch(reopened, again)
    assert answer in reopened.get(url + sid, headers=again).text

    stale = app.test_client()
    with stale.session_transaction() as state:
        state.update(
            user_concept_id=actor,
            auth_provider="google_oauth",
            user_email="old@example.test",
        )
    assert stale.get(url + sid).json["authenticated"] is False
    assert (
        stale.post(base + "set_chat_session", json={"session_id": sid}).status_code
        == 401
    )

    guest = app.test_client()
    for header in ("X-User-Concept-ID", "X-User-Client-ID"):
        for path in (sessions, url + sid, "/von/history/length?session_id=" + sid):
            plain = guest.get(path)
            claimed = guest.get(path, headers={header: actor})
            assert plain.status_code == claimed.status_code == 200
            assert claimed.json == plain.json and not claimed.json["authenticated"]
            assert marker not in claimed.text and sid not in claimed.text


def test_private_queue_reopens_only_for_the_bound_actor_and_workspace(login_site):
    db, app, login, _, _ = login_site
    for slug in ("author", "peer"):
        bind_researcher(db, slug)
    url = "/von/api/chat_prompt_queue"

    def bind(client, window, org=None):
        headers = {"X-Von-Window-Session": window}
        result = client.post(
            "/von/api/session/set_organisation",
            json={"organisation_concept_id": org},
            headers=headers,
        )
        assert result.status_code == 200
        return headers

    owner = app.test_client()
    actor = login(owner, "author")
    home = bind(owner, "queue-personal")
    marker = "Unpublished observation " + secrets.token_hex(8)
    result = owner.post(url, json={"prompt_raw": marker}, headers=home)
    assert result.status_code == 201
    key = result.json["item"]["queue_id"]
    assert owner.post("/von/api/auth/logout").status_code == 200
    reopened = app.test_client()
    assert login(reopened, "author") == actor
    fresh = bind(reopened, "queue-reopen")
    assert marker in reopened.get(url, headers=fresh).text

    peer = app.test_client()
    assert login(peer, "peer") != actor
    spoof = {**bind(peer, "queue-peer"), "X-User-Concept-ID": actor}
    db.concepts.insert_one({"concept_id": "#V#lab", "name": "lab", "relationships": {}})
    create_organisation_membership(actor, "#V#lab", "member")
    lab = bind(reopened, "queue-lab", "#V#lab")
    for client, headers in ((peer, spoof), (reopened, lab)):
        listing = client.get(url, headers=headers)
        assert listing.status_code == 200
        assert key not in listing.text and marker not in listing.text
        for method in ("PATCH", "DELETE"):
            hidden, missing = (
                client.open(
                    f"{url}/{candidate}",
                    method=method,
                    headers=headers,
                    json={"user_concept_id": actor, "prompt_raw": "Changed"},
                )
                for candidate in (key, secrets.token_hex(16))
            )
            assert hidden.status_code == missing.status_code == 404
            assert hidden.json == missing.json
            assert "current_status" not in hidden.text and marker not in hidden.text

    items = reopened.get(url, headers=fresh).json["items"]
    assert [(item["queue_id"], item["prompt_raw"]) for item in items] == [(key, marker)]
    assert reopened.delete(f"{url}/{key}", headers=fresh).status_code == 200
    assert marker not in reopened.get(url, headers=fresh).text


def test_private_conversation_routes_reject_unbound_identity(login_site, monkeypatch):
    from src.backend.security import access_control

    _, app, _, _, _ = login_site
    lookups = []

    def validate(candidate):
        lookups.append(candidate)
        return candidate

    monkeypatch.setattr(access_control, "_validate_person_concept", validate)
    guest = app.test_client()
    with guest.session_transaction() as state:
        # A local part of an email address is not a bound person identifier.
        state["user_id"] = "reader"
    for method, paths in (
        (
            "GET",
            (
                "api/chat_prompt_queue",
                "history/cost_summary",
                "history/debug",
                "history/llm_call_log",
                "history/telemetry_locator",
                "history/turn_failure_capsule",
                "history/turn_telemetry_access",
                "api/shared_conversations/invitees",
                "api/shared_conversations/invites",
                "api/shared_conversations/stream",
            ),
        ),
        (
            "POST",
            (
                "api/chat_prompt_queue",
                "history/read",
                "history/backfill_spoken",
                "api/shared_conversations/invite",
                "api/shared_conversations/invites/respond",
            ),
        ),
    ):
        for path in paths:
            reply = guest.open(
                "/von/" + path,
                method=method,
                headers={"X-User-Concept-ID": "#V#reader"},
            )
            assert reply.status_code == 401, path
    assert not lookups


@pytest.fixture
def paper_upload_site(login_site, tmp_path, monkeypatch):
    import io

    from PIL import Image

    db, app, login, _, _ = login_site
    assert db.concepts.count_documents({}) == 0
    monkeypatch.setenv("VON_BLOB_STORE_BACKEND", "local")
    monkeypatch.setenv("VON_BLOB_STORE_LOCAL_ROOT", str(tmp_path))
    monkeypatch.setenv("VON_EVENT_WORKFLOW_INTEGRATION_ENABLE", "0")
    monkeypatch.setenv("VON_INTERNAL_MCP_ENABLE", "0")
    for slug in ("author", "peer"):
        bind_researcher(db, slug)
    client = app.test_client()
    actor = login(client, "author")
    assert not resolve_live_semantic_roles(actor)
    stream = io.BytesIO()
    Image.new("RGB", (64, 64), "white").save(stream, "PDF", title="Synthetic paper")
    return db, app, login, client, actor, stream.getvalue()


@pytest.mark.parametrize("composer", [False, True])
def test_researcher_upload_reopens(paper_upload_site, tmp_path, monkeypatch, composer):
    import io
    from urllib.parse import quote

    from src.backend.languagemodels.llm_interface import OllamaClient
    from src.backend.languagemodels.structured_tool_calling.types import LLMResponse
    from src.backend.utilities.provision_file_uploads import provision_file_uploads
    from src.backend.workflows.durable import registry_factory

    db, app, login, client, actor, payload = paper_upload_site
    base = "/von/api/session/"

    def personal(c, h):
        assert (
            c.post(
                base + "set_organisation",
                headers=h,
                json={"organisation_concept_id": None},
            ).status_code
            == 200
        )

    def create_tab(tab, name):
        personal(client, tab)
        created = client.post(
            base + "create_chat_session", headers=tab, json={"session_name": name}
        )
        assert created.status_code == 200
        return created.json["session_id"]

    headers = {"X-Von-Window-Session": "paper-window"}
    sid = create_tab(headers, "Reading")
    other_sid = create_tab({"X-Von-Window-Session": "second-window"}, "Elsewhere")

    def upload():
        form = {"file": (io.BytesIO(payload), "study.pdf")}
        if composer:
            form["conversation_attachment"] = "1"
        return client.post("/von/api/files/upload", headers=headers, data=form)

    count = db.concepts.count_documents({})
    blocked = upload()
    assert (
        blocked.status_code == 503
        and blocked.json["error"] == "file_copy_type_not_provisioned"
    )
    assert not list(tmp_path.rglob("*"))
    assert "#V#computer_file_copy" in provision_file_uploads()["missing"]
    assert db.concepts.count_documents({}) == count
    assert provision_file_uploads(apply=True, approved=True)["ready"]
    query = {"concept_id": "#V#computer_file_copy"}
    parent = db.concepts.find_one(query)
    count = db.concepts.count_documents({})
    result = upload()
    assert result.status_code in (200, 201), result.json
    cid = result.json["uploaded"]["concept_id"]
    assert db.concepts.count_documents({}) == count + 1
    assert db.concepts.find_one(query) == parent
    assert AccessEvaluator(actor, None, True).can_access(cid)
    assert not AccessEvaluator("#V#other", None, True).can_access(cid)
    if composer:
        path = result.json["image_attachment"]["url"]
        assert upload().json["uploaded"]["concept_id"] == cid
        monkeypatch.setattr(
            registry_factory, "_launch_deferred_registry_work", lambda **kwargs: None
        )
        monkeypatch.setattr(
            OllamaClient,
            "generate_with_tools",
            lambda *a, **k: LLMResponse(text_response="Synthetic reply"),
        )
        sent = client.post(
            "/von/generate",
            headers=headers,
            json={
                "conversation_session_id": sid,
                "prompt": "Keep this paper with my notes",
                "image_attachment_ids": [cid],
                "model": "fixture-model",
                "model_provider": "ollama",
            },
        )
        assert sent.status_code == 200 and sent.json["response"] == "Synthetic reply"
    else:
        assert result.json["chat_history_recorded"]
        path = "/von/api/files/" + quote(cid, safe="") + "/download"
    assert client.get(path).data == payload
    assert client.post("/von/api/auth/logout").status_code == 200
    fresh = app.test_client()
    assert login(fresh, "author") == actor
    again = {"X-Von-Window-Session": "reopened-paper-window"}
    personal(fresh, again)
    opened = fresh.post(
        base + "set_chat_session", headers=again, json={"session_id": sid}
    )
    assert opened.status_code == 200
    history = opened.json["history"]
    if composer:
        user_message = next(m for m in history if m["role"] == "user")
        descriptor = user_message["image_attachments"][0]
        assert descriptor["concept_id"] == cid
        assert descriptor["filename"] == "study.pdf"
        assert descriptor["url"] == path
    else:
        assert any(cid in m["content"] for m in history)
    assert fresh.get(path).data == payload
    other = fresh.get("/von/history?session_id=" + other_sid, headers=again)
    assert other.status_code == 200 and cid not in other.text
    peer = app.test_client()
    login(peer, "peer")
    hidden = peer.get(path, headers={"X-User-Concept-ID": actor})
    missing = peer.get(path.replace(quote(cid, safe=""), "missing"))
    assert hidden.status_code == missing.status_code == 404
    assert hidden.json == missing.json
    assert (
        app.test_client().get(path, headers={"X-User-Concept-ID": actor}).status_code
        == 401
    )


@pytest.mark.parametrize(
    ("kind", "reference"),
    [("identifier", "10.1234/private-study"), ("citation", "A field study (2024)")],
)
def test_personal_pdf_link_and_reopen(
    paper_upload_site, login_site, kind, reference, tmp_path, monkeypatch
):
    import io

    from src.backend.utilities.provision_file_uploads import provision_file_uploads

    db, app, login, author, actor, payload = paper_upload_site
    _, _, _, csrf, _ = login_site
    assert provision_file_uploads(apply=True, approved=True)["ready"]
    peer = app.test_client()
    login(peer, "peer")
    page = "/von/papers"

    def upload(client, name, data=payload):
        response = client.post(
            "/von/api/files/upload",
            data={"file": (io.BytesIO(data), name), "conversation_attachment": "1"},
        )
        assert response.status_code == 201
        return response.json["uploaded"]

    pdf = upload(author, "private-study.pdf")
    other = upload(peer, "other-study.pdf")
    invalid = upload(author, "disguised.pdf", b"plain text")
    count = db.concepts.count_documents({})

    def submit(client, action, **extra):
        fields = {
            "csrf": csrf(client),
            "kind": kind,
            "reference": reference,
            "action": action,
        }
        fields.update(extra)
        return client.post(page, data=fields)

    assert submit(author, "save").status_code == 200
    assert submit(peer, "save").status_code == 200
    choices = submit(author, "choose_pdf")
    assert choices.status_code == 200
    assert b"private-study.pdf" in choices.data
    assert b"other-study.pdf" not in choices.data
    assert other["concept_id"].encode() not in choices.data

    fields = {"file_id": pdf["concept_id"], "version": "0"}
    assert submit(author, "link_pdf", csrf="expired", **fields).status_code == 403
    assert submit(author, "link_pdf", owner=actor, **fields).status_code == 400
    assert (
        app.test_client()
        .post(
            page,
            data=dict(action="link_pdf", csrf=csrf(author), **fields),
            headers={"X-User-Concept-ID": actor},
        )
        .status_code
        == 401
    )
    missing = submit(peer, "link_pdf", file_id="#V#missing", version="0")
    foreign = submit(peer, "link_pdf", **fields)
    assert missing.status_code == foreign.status_code == 404
    assert missing.data == foreign.data
    assert (
        submit(
            author, "link_pdf", file_id=invalid["concept_id"], version="0"
        ).status_code
        == 404
    )

    # Losing the upload prerequisite must not prevent reuse of existing files.
    from src.backend.server.routes import private_paper_routes

    def unavailable():
        raise private_paper_routes.FileCopyTypeUnavailable("unavailable")

    with monkeypatch.context() as disabled:
        disabled.setattr(private_paper_routes, "require_upload_type", unavailable)
        choices = submit(author, "choose_pdf")
        assert b"Uploads need site setup" in choices.data
        assert b'type="file"' not in choices.data
        assert b"private-study.pdf" in choices.data
        assert b"other-study.pdf" not in choices.data
        linked = submit(author, "link_pdf", **fields)
    assert linked.status_code == 200 and b"PDF linked" in linked.data
    assert submit(author, "link_pdf", **fields).status_code == 409
    assert submit(author, "unlink_pdf", version="0").status_code == 409
    assert author.post("/von/api/auth/logout").status_code == 200
    fresh = app.test_client()
    assert login(fresh, "author") == actor
    assert b"Download PDF" in fresh.get(page).data
    assert b"Download PDF" in submit(fresh, "find").data
    opened = submit(fresh, "download_pdf", version="1")
    assert opened.data == payload and opened.mimetype == "application/pdf"
    assert opened.headers["Content-Disposition"].startswith("attachment;")
    assert "no-store" in opened.headers["Cache-Control"]
    assert b"private-study.pdf" not in peer.get(page).data
    assert submit(peer, "download_pdf", version="1").status_code == 404
    # The link is a reference, never a continuing grant after a scope change.
    from src.backend.db.repositories.concepts_repository import ConceptsRepository

    find = ConceptsRepository.find

    def changed_audience(*args, **kwargs):
        for doc in find(*args, **kwargs):
            if doc.get("concept_id") == pdf["concept_id"]:
                doc["relationships"]["#V#specific_to_organisation"] = ["#V#lab"]
            yield doc

    with monkeypatch.context() as patch:
        patch.setattr(ConceptsRepository, "find", changed_audience)
        assert submit(fresh, "download_pdf", version="1").status_code == 404
        assert b"private-study.pdf" not in submit(peer, "choose_pdf").data
    (original,) = tmp_path.rglob("private-study.pdf")
    original.write_bytes(payload + b"changed")
    assert submit(fresh, "download_pdf", version="1").status_code == 404
    original.write_bytes(payload)
    exported = submit(fresh, "export")
    assert exported.status_code == 200
    assert pdf["concept_id"].encode() not in exported.data
    assert b"private-study.pdf" not in exported.data
    assert db.concepts.count_documents({}) == count
    assert submit(fresh, "unlink_pdf", version="1").status_code == 200
    assert b"Download PDF" not in fresh.get(page).data
    assert submit(fresh, "download_pdf", version="1").status_code == 404
    assert submit(fresh, "link_pdf", **fields).status_code == 409
    assert fresh.get(pdf["url"]).data == payload


def test_direct_library_upload(paper_upload_site, login_site, tmp_path, monkeypatch):
    import io

    from src.backend.server.routes import private_paper_routes
    from src.backend.services.conversation_image_service import MAX_IMAGE_BYTES
    from src.backend.utilities.provision_file_uploads import provision_file_uploads

    db, app, login, author, actor, payload = paper_upload_site
    _, _, _, csrf, _ = login_site
    page = "/von/papers"
    entry = {"kind": "identifier", "reference": "PMID:12345678"}
    token = csrf(author)
    request = {**entry, "csrf": token, "action": "upload_pdf", "version": "0"}

    def upload(data=payload, **changes):
        return author.post(
            page,
            data={**request, "pdf": (io.BytesIO(data), "field-study.pdf"), **changes},
        )

    def submit(client, action, **fields):
        return client.post(
            page, data={**entry, "csrf": csrf(client), "action": action, **fields}
        )

    missing = upload()
    assert missing.status_code == 404
    assert submit(author, "save").status_code == 200
    picker = submit(author, "choose_pdf")
    assert picker.status_code == 200
    assert 'type="file"' not in picker.text
    assert "Uploads need site setup" in picker.text
    assert "computer_file_copy" not in picker.text
    assert upload().status_code == 503
    assert not list(tmp_path.rglob("*"))
    assert provision_file_uploads(apply=True, approved=True)["ready"]
    ready = submit(author, "choose_pdf")
    assert 'type="file"' in ready.text and "Uploads need site setup" not in ready.text
    original_type = db.concepts.find_one({"concept_id": "#V#computer_file_copy"})
    assert original_type
    before = db.concepts.count_documents({})
    assert upload(csrf="stale").status_code == 403
    assert upload(owner=actor).status_code == 400
    assert upload(action="unlink_pdf").status_code == 400
    assert upload(version="1").status_code == 409
    assert upload(b"not a PDF").status_code == 400
    assert upload(b"%PDF-" + b"x" * MAX_IMAGE_BYTES).status_code == 413
    assert upload(b"x" * (MAX_IMAGE_BYTES + 100000)).status_code == 413
    assert (
        upload(
            pdf=[(io.BytesIO(payload), "a.pdf"), (io.BytesIO(payload), "b.pdf")]
        ).status_code
        == 400
    )
    peer = app.test_client()
    login(peer, "peer")
    assert (
        peer.post(
            page, data={**request, "pdf": (io.BytesIO(payload), "peer.pdf")}
        ).status_code
        == 403
    )
    denied = peer.post(
        page,
        data={**request, "csrf": csrf(peer), "pdf": (io.BytesIO(payload), "peer.pdf")},
    )
    absent = peer.post(
        page,
        data={
            **request,
            "csrf": csrf(peer),
            "reference": "PMID:87654321",
            "pdf": (io.BytesIO(payload), "peer.pdf"),
        },
    )
    assert denied.status_code == absent.status_code == 404
    assert denied.data == absent.data
    assert db.concepts.count_documents({}) == before
    assert not list(tmp_path.rglob("*"))

    # A stored private copy must remain recoverable if the link write fails.
    def interrupt(*args, **kwargs):
        raise RuntimeError("interrupted")

    with monkeypatch.context() as patch:
        patch.setattr(private_paper_routes, "update_private_pdf", interrupt)
        failure = upload()
        assert failure.status_code == 503
        assert b"recent uploads" in failure.data
    assert b"Download PDF" not in author.get(page).data
    assert b"field-study.pdf" in submit(author, "choose_pdf").data
    assert db.concepts.count_documents({}) == before + 1
    linked = upload()
    assert linked.status_code == 200 and b"PDF linked" in linked.data
    assert upload(payload + b"new").status_code == 409
    assert db.concepts.count_documents({}) == before + 1
    assert (
        db.concepts.find_one({"concept_id": "#V#computer_file_copy"}) == original_type
    )
    assert len(list(tmp_path.rglob("field-study.pdf"))) == 1
    assert db.chat_history.count_documents({}) == 0
    assert author.post("/von/api/auth/logout").status_code == 200
    reopened = app.test_client()
    assert login(reopened, "author") == actor
    assert submit(reopened, "download_pdf", version="1").data == payload
    assert submit(peer, "save").status_code == 200
    assert b"field-study.pdf" not in submit(peer, "choose_pdf").data
    assert submit(peer, "download_pdf", version="1").status_code == 404


def test_direct_library_upload_preserves_concurrent_link(
    paper_upload_site, login_site, monkeypatch
):
    import io

    from src.backend.server.routes import private_paper_routes
    from src.backend.utilities.provision_file_uploads import provision_file_uploads

    db, _, _, author, _, payload = paper_upload_site
    _, _, _, csrf, _ = login_site
    assert provision_file_uploads(apply=True, approved=True)["ready"]
    form = {"csrf": csrf(author), "kind": "citation", "reference": "Two tabs (2026)"}
    page = "/von/papers"
    assert author.post(page, data={**form, "action": "save"}).status_code == 200
    store = private_paper_routes.store_image
    winner = payload + b"\n% other copy"

    def submit(action, version="0", **fields):
        return author.post(
            page, data={**form, "version": version, "action": action, **fields}
        )

    def store_during_switch(**kwargs):
        stored = store(**kwargs)
        # Another form commits its choice between storage and the conditional write.
        with monkeypatch.context() as nested:
            nested.setattr(private_paper_routes, "store_image", store)
            assert (
                submit("upload_pdf", pdf=(io.BytesIO(winner), "winner.pdf")).status_code
                == 200
            )
        return stored

    monkeypatch.setattr(private_paper_routes, "store_image", store_during_switch)
    conflict = submit("upload_pdf", pdf=(io.BytesIO(payload), "earlier.pdf"))
    assert conflict.status_code == 409
    assert b"recent uploads" in conflict.data and b"winner.pdf" in conflict.data
    assert submit("download_pdf", "1").data == winner
    assert submit("unlink_pdf", "1").status_code == 200
    options = author.post(page, data={**form, "action": "choose_pdf"})
    assert b"earlier.pdf" in options.data and b"winner.pdf" in options.data
    assert db.chat_history.count_documents({}) == 0


@pytest.fixture
def reading_site(paper_upload_site, login_site):
    import io

    from src.backend.utilities.provision_file_uploads import provision_file_uploads

    db, app, login, author, actor, scan = paper_upload_site
    _, _, _, csrf, _ = login_site
    assert provision_file_uploads(apply=True, approved=True)["ready"]
    entry = {"reference": "arXiv:2401.12345v2", "kind": "identifier"}

    def submit(client, action="read_pdf", **fields):
        data = {**entry, "action": action, "csrf": csrf(client)}
        if action != "save":
            data["version"] = "1"
        return client.post("/von/papers", data={**data, **fields})

    def upload(payload):
        assert submit(author, "save").status_code == 200
        linked = submit(
            author, "upload_pdf", version="0", pdf=(io.BytesIO(payload), "study.pdf")
        )
        assert linked.status_code == 200 and b"PDF linked" in linked.data
        assert author.post("/von/api/auth/logout").status_code == 200
        reopened = app.test_client()
        assert login(reopened, "author") == actor
        return reopened

    return db, app, login, submit, upload, scan


def test_private_pdf_reading_reopens_without_persisting_text(reading_site, monkeypatch):
    import pymupdf

    from src.backend.services import file_bytes_text_projection_service as projection

    if not projection._pdf_parser_isolation_supported():
        pytest.skip("hard PDF parser isolation is not available on this host")
    db, _, _, submit, upload, _ = reading_site
    marker = "Field reading " + secrets.token_hex(8)
    with pymupdf.open() as document:
        document.new_page().insert_text((50, 60), marker + " <script>bad()</script>")
        document.new_page().insert_text((50, 60), "Second page result")
        payload = document.tobytes()
    owner = upload(payload)
    before = db.private_papers.find_one({})
    concepts = db.concepts.count_documents({})
    opened = submit(owner)
    assert opened.status_code == 200 and "no-store" in opened.headers["Cache-Control"]
    view = BeautifulSoup(opened.data, "html.parser")
    text = view.select_one(".pdf-text")
    assert marker in text.get_text() and "Second page result" in text.get_text()
    assert "<script>bad()</script>" in text.get_text() and text.find("script") is None
    assert "Partial text" not in opened.text
    assert marker not in owner.get("/von/papers").text
    assert marker not in submit(owner, "export").text
    monkeypatch.setattr(projection, "MAX_PDF_PAGES", 1)
    limited = submit(owner)
    assert "Partial text" in limited.text and marker in limited.text
    assert "Second page result" not in limited.text
    assert submit(owner, "download_pdf").data == payload
    assert db.private_papers.find_one({}) == before
    assert db.concepts.count_documents({}) == concepts
    assert db.chat_history.count_documents({}) == 0


def test_private_pdf_reading_denies_before_parsing(reading_site, monkeypatch, tmp_path):
    from src.backend.services import file_bytes_text_projection_service as projection

    _, app, login, submit, upload, scan = reading_site
    owner = upload(scan)
    peer = app.test_client()
    login(peer, "peer")

    def unexpected(*args, **kwargs):
        pytest.fail("Denied requests must not parse a PDF")

    monkeypatch.setattr(projection, "_run_isolated_pdf_worker", unexpected)
    assert (
        app.test_client()
        .post(
            "/von/papers",
            data={"action": "read_pdf", "version": "1"},
            headers={"X-User-Concept-ID": "#V#author"},
        )
        .status_code
        == 401
    )
    assert submit(owner, csrf="expired").status_code == 403
    assert submit(owner, file_id="#V#other").status_code == 400
    assert submit(owner, version="0").status_code == 404
    denied = submit(peer)
    absent = submit(peer, reference="arXiv:2401.00001")
    assert (
        denied.status_code == absent.status_code == 404 and denied.data == absent.data
    )
    assert submit(peer, "save").status_code == 200
    assert submit(peer).data == absent.data
    (original,) = tmp_path.rglob("study.pdf")
    original.write_bytes(scan + b"changed")
    assert submit(owner).status_code == 404
    original.write_bytes(scan)
    assert submit(owner, "unlink_pdf").status_code == 200
    assert submit(owner).status_code == 404


def test_private_pdf_reading_fallback_preserves_download(reading_site, monkeypatch):
    from src.backend.services import file_bytes_text_projection_service as projection

    _, _, _, submit, upload, scan = reading_site
    owner = upload(scan)
    if projection._pdf_parser_isolation_supported():
        response = submit(owner)
        assert "No embedded text" in response.text
        assert "Download PDF" in response.text
    monkeypatch.setattr(projection, "_pdf_parser_isolation_supported", lambda: False)
    response = submit(owner)
    assert "Text preview is unavailable" in response.text
    assert "pdf_parser_" not in response.text
    assert submit(owner, "download_pdf").data == scan


def test_correct_reference_keeps_original_upload_for_fresh_login(reading_site):
    db, app, login, submit, upload, payload = reading_site
    owner = upload(payload)
    page = "/von/papers"
    view = BeautifulSoup(owner.get(page).data, "html.parser")
    editor = view.select_one('input[value="correct"]').find_parent("form")
    fields = {
        node["name"]: node["value"] for node in editor.select('input[type="hidden"]')
    }
    correction = {
        **fields,
        "new_kind": "identifier",
        "replacement": "10.5555/corrected",
    }
    assert owner.post(page, data={**correction, "pdf_version": "0"}).status_code == 409
    before = db.private_papers.find_one({})
    result = owner.post(page, data=correction)
    assert result.status_code == 200 and "Reference corrected" in result.text
    assert db.private_papers.find_one({})["pdf"] == before["pdf"]
    assert owner.post("/von/api/auth/logout").status_code == 200
    reopened = app.test_client()
    login(reopened, "author")
    assert submit(reopened, "download_pdf").status_code == 404
    assert (
        submit(reopened, "download_pdf", reference="10.5555/corrected").data == payload
    )
    peer = app.test_client()
    login(peer, "peer")
    assert (
        submit(peer, "download_pdf", reference="10.5555/corrected").status_code == 404
    )
