"""Real login, queue and tool dispatch. Only login provider and LLM replies are scripted."""

import json
import secrets

from src.backend.languagemodels.llm_interface import OllamaClient
from src.backend.languagemodels.structured_tool_calling.types import (
    LLMResponse,
    ToolCall,
)
from src.backend.services.organisation_membership_service import (
    create_organisation_membership,
)
from tests.backend.test_private_library_login import bind_researcher, login_site  # noqa: F401


def ask(client, h, sid, prompt, actions, monkeypatch):
    prefix = "lab-" + secrets.token_hex(5) + "-"
    pending = list(actions)
    replies = []

    def model(self, prompt, available_tools, **kwargs):
        results = [(r.tool_name, r.output) for r in kwargs.get("tool_results") or []]
        if not results:
            results = [
                (m.get("name"), json.loads(m["content"]))
                for m in kwargs.get("context") or []
                if m.get("role") == "tool"
                and m.get("tool_call_id", "").startswith(prefix)
            ]
        if results:
            reply = results[-1][1]
            if reply.get("schema_version") == "turn_evidence_envelope.v1":
                assert not reply["preview_truncated"]
                reply = json.loads(reply["preview"])
            replies.append(reply)
        if not pending:
            return LLMResponse(text_response="Checked the operation.")
        name, args = pending.pop(0)
        return LLMResponse(
            text_response="",
            tool_calls=[
                ToolCall(
                    tool_name=name, payload=args, call_id=prefix + secrets.token_hex(6)
                )
            ],
        )

    monkeypatch.setattr(OllamaClient, "generate_with_tools", model)
    ids = {
        "attempt_id": secrets.token_hex(16),
        "client_request_id": secrets.token_hex(16),
    }
    q = client.post(
        "/von/api/chat_prompt_queue",
        json={**ids, "prompt_raw": prompt, "status": "in_progress", "session_id": sid},
        headers=h,
    )
    assert q.status_code == 201
    r = client.post(
        "/von/generate",
        json={
            **ids,
            "prompt_queue_id": q.json["item"]["queue_id"],
            "conversation_session_id": sid,
            "prompt": prompt,
            "model": "fixture-model",
            "model_provider": "ollama",
        },
        headers=h,
    )
    assert r.status_code == 200 and r.json["request_id"] == ids["client_request_id"]
    assert not pending and len(replies) == len(actions), repr(replies)[:500]
    return replies


def invoke(name, **kw):
    return ("turn_invoke_capability", {"name": name, "arguments": kw})


def notebook(client, org=None):
    h = {"X-Von-Window-Session": "notebook-" + secrets.token_hex(7)}
    assert (
        client.post(
            "/von/api/session/set_organisation",
            json={"organisation_concept_id": org},
            headers=h,
        ).status_code
        == 200
    )
    r = client.post(
        "/von/api/session/create_chat_session",
        json={"session_name": "Lab notebook"},
        headers=h,
    )
    assert r.status_code == 200
    return h, r.json["session_id"]


def test_turn_actions(request, monkeypatch):
    db, app, login, csrf, _ = request.getfixturevalue("login_site")
    from src.backend.services import turn_execution_record_service

    # mongomock cannot process PyMongo query comments. Preserve actual journal writes.
    monkeypatch.setattr(
        turn_execution_record_service,
        "_turn_execution_mongo_comment",
        lambda *a, **kw: None,
    )
    from src.backend.workflows.durable import registry_factory

    monkeypatch.setattr(
        registry_factory, "_launch_deferred_registry_work", lambda **kw: None
    )
    for slug in ("author", "peer", "outsider"):
        bind_researcher(db, slug)
    c = app.test_client()
    actor = login(c, "author")
    h, sid = notebook(c)
    doi = "10.5555/field-data-" + secrets.token_hex(4)

    gateway = app.config["INTERNAL_MCP_GATEWAY"]
    assert not gateway.enabled
    (disabled,) = ask(
        c,
        h,
        sid,
        "Save the paper privately.",
        [invoke("save_private_paper", reference=doi)],
        monkeypatch,
    )
    assert not disabled.get("success") and not db.private_papers.count_documents({})
    monkeypatch.setenv("VON_RESEARCH_CHAT_ENABLE", "1")
    found, saved = ask(
        c,
        h,
        sid,
        f"Keep {doi} in My Papers.",
        [
            ("turn_capabilities", {"query": "private paper", "limit": 10}),
            invoke("save_private_paper", reference=doi),
        ],
        monkeypatch,
    )

    assert saved["success"] and found["delegated_total"] > 0
    assert db.private_papers.count_documents({"owner": actor, "doi": doi}) == 1
    assert not gateway.enabled

    def perform(name, **args):
        (reply,) = ask(
            c, h, sid, "Use my private library.", [invoke(name, **args)], monkeypatch
        )
        return reply

    # A retry and an unrelated identifier should prove actual library behaviour.
    assert perform("save_private_paper", reference=doi)["success"]
    assert db.private_papers.count_documents({"owner": actor, "doi": doi}) == 1
    assert (
        perform("save_private_paper", reference="PMID:12345678")["citation"]["PMID"]
        == "12345678"
    )
    assert (
        perform("get_private_paper", reference="PMID:12345678")["citation"]["PMID"]
        == "12345678"
    )
    assert not perform("get_private_paper", reference="PMID:23456789").get("success")
    assert db.private_papers.count_documents({"owner": actor}) == 2
    assert not perform(
        "preview_paper_citation", reference=doi, target="Unrelated Lab"
    ).get("success")
    lab = "#V#test_group"
    db.concepts.insert_one(
        {"concept_id": lab, "name": "Methods Group", "relationships": {}}
    )
    create_organisation_membership(actor, lab, "member")
    note = "private observation " + secrets.token_hex(6)
    db.private_papers.update_one({"owner": actor, "doi": doi}, {"$set": {"note": note}})
    assert perform("get_private_paper", reference=doi)["note"] == note
    preview = perform("preview_paper_citation", reference=doi, target="Methods Group")
    assert (
        preview["target"] == lab and not preview["changed"] and not preview["published"]
    )
    url = preview["review_url"]
    page = c.get(url)
    assert page.status_code == 200 and doi in page.text
    assert note not in page.text and note not in json.dumps(preview)
    from bs4 import BeautifulSoup

    content = BeautifulSoup(page.data, "html.parser")
    for script in content.select("script[src]"):
        assert c.get(script["src"]).status_code == 200
    other = app.test_client()
    peer = login(other, "peer")
    create_organisation_membership(peer, lab, "member")
    assert other.get(url).status_code == 404
    assert c.get(url + "invalid").status_code == 404
    form = {"action": "publish", "csrf": csrf(c)}
    group, group_sid = notebook(c, lab)
    (hidden,) = ask(
        c,
        group,
        group_sid,
        "Find my private library note.",
        [invoke("get_private_paper", reference=doi)],
        monkeypatch,
    )
    assert not hidden.get("success") and "citation" not in hidden
    (bypass,) = ask(
        c,
        h,
        sid,
        "Publish without a preview.",
        [invoke("store_text_assertion", text="no", scope_mode="organisation")],
        monkeypatch,
    )
    assert not bypass.get("success")
    assert c.post(url, headers=h, data=form).status_code == 403
    assert (
        c.post(url, headers=group, data={**form, "csrf": "invalid"}).status_code == 403
    )
    assert c.post(url, headers=group, data={**form, "target": lab}).status_code == 403
    assert db.scoped_knowledge_assertions.count_documents({}) == 0
    published = c.post(url, headers=group, data=form)
    assert (
        published.status_code == 200
        and published.json["changed"]
        and published.json["target"] == lab
    )
    again = c.post(url, headers=group, data=form)
    assert (
        not again.json["changed"]
        and again.json["assertion_id"] == published.json["assertion_id"]
    )
    (record,) = db.scoped_knowledge_assertions.find({})
    assert record["scope"]["audience_keys"] == ["org:" + lab]
    assert json.loads(record["object_text"]["text"]) == preview["citation"]
    assert note not in json.dumps(record, default=str)
    # A delayed submission cannot undo an author's subsequent withdrawal.
    from src.backend.services.scoped_assertion_service import retract_scoped_assertion

    retract_scoped_assertion(
        assertion_id=record["assertion_id"],
        acting_user_concept_id=actor,
        organisation_concept_id=lab,
    )
    assert c.post(url, headers=group, data=form).status_code == 404
    assert db.scoped_knowledge_assertions.find_one()["status"] == "retracted"
    # Invalidate an existing review when its source changes.
    db.private_papers.update_one(
        {"owner": actor, "doi": doi}, {"$set": {"title": "Revised title"}}
    )
    assert c.post(url, headers=group, data=form).status_code == 404
    newer = perform("preview_paper_citation", reference=doi, target=lab)["review_url"]
    from src.backend.services.organisation_membership_service import (
        remove_organisation_membership,
    )

    remove_organisation_membership(actor, lab)
    assert c.get(newer).status_code == 404
    assert c.post(newer, headers=group, data=form).status_code in {403, 404}
    assert db.scoped_knowledge_assertions.count_documents({}) == 1
    assert not gateway.enabled

    # A pending invite disables account-private tools even for the owner.
    from src.backend.services.shared_conversation_service import INVITES_COLLECTION_NAME

    db[INVITES_COLLECTION_NAME].insert_one(
        {"session_id": sid, "status": "pending", "invite_id": "trial"}
    )
    before = db.private_papers.count_documents({})
    blocked = perform("save_private_paper", reference="PMID:23456789")
    assert (
        not blocked.get("success") and db.private_papers.count_documents({}) == before
    )
    assert not gateway.enabled
