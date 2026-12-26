"""Shared audience contract. Run with a disposable loopback replica set."""

from contextlib import nullcontext

import pytest
from pymongo.errors import WriteError

from src.backend.services import shared_conversation_service as sharing
from src.backend.services import shared_conversation_transactions as tx
from tests.backend.test_indexed_transcript_search import real_db  # noqa: F401

OWNER = "#V#owner"
USER = "#V#reader"
LAB = "#V#lab"
NEW = "#V#other"
SID = "conversation"


@pytest.fixture
def audience(real_db, monkeypatch):  # noqa: F811
    coll = real_db.shared_conversation_invites
    real_db.chat_history.insert_one(
        {
            "session_id": SID,
            "user_id": OWNER,
            "namespace": OWNER + "@lab",
            "organisation_concept_id": LAB,
        }
    )
    members = {OWNER: {LAB, NEW}, USER: {LAB, NEW}}
    monkeypatch.setattr(sharing, "_get_collection", lambda: coll)
    monkeypatch.setattr(
        tx,
        "is_user_member_of_organisation",
        lambda actor, org: org in members.get(actor, ()),
    )
    monkeypatch.setattr(
        tx, "ontology_authority_membership_mutation_barrier", nullcontext
    )
    monkeypatch.setattr(
        tx, "organisation_membership_scope_barrier", lambda *args: nullcontext()
    )
    monkeypatch.setattr(
        "src.backend.services.episode_logging_service.log_episode", lambda **kw: None
    )
    return coll, members


def invitation():
    return {
        "session_id": SID,
        "inviter_user_id": OWNER,
        "invitee_user_id": USER,
        "organisation_concept_id": LAB,
        "invite_id": "i",
    }


def accept(coll, org=LAB):
    return tx.respond(
        coll,
        {"invite_id": "i", "invitee_user_id": USER, "status": "pending"},
        {"status": "accepted"},
        org,
    )


def test_move_rollback_and_preflight(audience, monkeypatch):
    coll, members = audience
    tx.create(coll, invitation())
    assert accept(coll, NEW) is None and accept(coll)
    members[USER].remove(NEW)
    before = coll.find_one({})
    parent = coll.database.chat_history.find_one({})
    plan, code = tx.move(OWNER, SID, LAB, NEW, preview=True)
    assert code == 200 and plan["invites_to_revoke"] == [USER]
    assert coll.find_one({}) == before

    def fail(*args):
        raise WriteError("abort")

    monkeypatch.setattr(tx, "_write_parent", fail)
    assert tx.move(OWNER, SID, LAB, NEW)[1] == 503
    assert coll.find_one({}) == before
    assert coll.database.chat_history.find_one({}) == parent


@pytest.mark.parametrize("pending", [False, True])
def test_retry_must_recheck_scope_after_competing_move(audience, monkeypatch, pending):
    coll, _members = audience
    if pending:
        tx.create(coll, invitation())
    parent = tx._parent

    def move_between_read_and_write(*args):
        row = parent(*args)
        monkeypatch.setattr(tx, "_parent", parent)
        assert tx.move(OWNER, SID, LAB, NEW)[1] == 200
        return row

    monkeypatch.setattr(tx, "_parent", move_between_read_and_write)
    if pending:
        assert accept(coll) is None
    else:
        with pytest.raises(tx.ConversationUnavailable):
            tx.create(coll, invitation())
    assert not coll.find_one({"status": {"$in": ["pending", "accepted"]}})
    assert coll.database.chat_history.find_one({})["namespace"] == OWNER + "@other"


def test_accepted_grant_tracks_workspace_and_live_membership(audience):
    coll, members = audience
    with pytest.raises(tx.ConversationUnavailable):
        tx.create(
            coll, {**invitation(), "inviter_user_id": USER, "invitee_user_id": OWNER}
        )
    assert tx.create(coll, invitation())["created"]
    assert not tx.create(coll, invitation())["created"]
    assert accept(coll) and not accept(coll)
    members[OWNER].remove(LAB)
    assert tx.move(OWNER, SID, LAB, NEW)[1] == 403
    assert not tx.accepted(coll, USER, SID, LAB)
    members[OWNER].add(LAB)
    assert tx.move(OWNER, SID, LAB, NEW)[0]["invites_revoked"] == 0
    assert not tx.accepted(coll, USER, SID, LAB)
    assert tx.accepted(coll, USER, SID, NEW)
    members[USER].remove(NEW)
    assert not tx.accepted(coll, USER, SID, NEW)
    assert coll.database.chat_history.find_one({})["conversation_acl_revision"] == 3


def test_open_stream_and_revocation_use_same_parent(audience):
    coll, _members = audience
    tx.create(coll, invitation())
    assert tx.stream_binding(USER, OWNER, SID, LAB) is None
    assert accept(coll)
    initial = tx.stream_binding(USER, OWNER, SID, LAB)
    assert initial and not tx.stream_binding(USER, OWNER, SID, NEW)
    result = tx.revoke(coll, {"session_id": SID, "status": "accepted"}, "closed")
    assert result == {"revoked_count": 1, "invitee_ids": [USER], "invite_ids": ["i"]}
    assert tx.stream_binding(USER, OWNER, SID, LAB) is None
    assert tx.stream_binding(OWNER, OWNER, SID, LAB) != initial
    assert not tx.accepted(coll, USER, SID, LAB)


def test_shared_mcp_projection_keeps_source_links_private(monkeypatch):
    from src.backend.integrations.internal_mcp import catalogue
    from src.backend.services import chat_history_service as history

    monkeypatch.setattr(tx, "enabled", lambda: True)
    access = {
        "success": True,
        "access_mode": "invitee",
        "read_user_id": OWNER,
        "requested_user_id": USER,
        "session_id": SID,
        "read_namespace": OWNER + "@lab",
    }
    attachment = {"concept_id": "#V#file", "filename": "protected.pdf"}
    turn = {
        "role": "user",
        "turn_id": "question",
        "content": "question",
        "image_attachments": [attachment],
    }
    monkeypatch.setattr(
        catalogue, "_resolve_chat_history_read_target", lambda kw: access
    )
    monkeypatch.setattr(
        history,
        "get_chat_history_transcript_page",
        lambda **kw: {"found": True, "messages": [turn]},
    )
    shared = catalogue._conversation_transcript_page_source()
    assert shared["messages"][0]["turn_id"] == "question"
    assert "protected.pdf" not in str(shared) and "#V#file" not in str(shared)
    access.update(access_mode="owner", requested_user_id=OWNER)
    assert catalogue._conversation_transcript_page_source()["messages"][0][
        "image_attachments"
    ] == [attachment]


def test_signed_reopen_is_read_only_and_hides_file_links(audience, monkeypatch):
    from flask import Flask

    from src.backend.server.routes.von_routes import von_bp
    from src.backend.services import chat_history_service as history

    invites, members = audience
    parents = invites.database.chat_history
    tx.create(invites, invitation())
    assert accept(invites)
    turn = {
        "role": "user",
        "turn_id": "original",
        "content": "read the attachment",
        "image_attachments": [{"filename": "protected.pdf", "concept_id": "#V#file"}],
    }
    parents.update_one({"user_id": OWNER}, {"$set": {"history": [turn]}})
    parents.insert_one(
        {
            "user_id": USER,
            "namespace": USER + "@lab",
            "session_id": SID,
            "organisation_concept_id": LAB,
            "history": [{"role": "user", "turn_id": "local", "content": "legacy"}],
        }
    )
    original = parents.find_one({"user_id": OWNER})
    monkeypatch.setattr(tx, "enabled", lambda: True)
    monkeypatch.setattr(
        history, "get_chat_history_collection_service", lambda **kw: parents
    )
    monkeypatch.setattr(
        history,
        "set_chat_history_for_session",
        lambda **kw: pytest.fail("reopen tried to change the owner's history"),
    )
    app = Flask(__name__)
    app.secret_key = "synthetic-test"
    app.register_blueprint(von_bp, url_prefix="/von")
    with app.test_client() as client:
        with client.session_transaction() as signed:
            signed["user_concept_id"] = USER
            signed["organisation_concept_id"] = LAB
            signed["namespace"] = USER + "@lab"
        response = client.post(
            "/von/api/session/set_chat_session", json={"session_id": SID}
        )
        assert response.status_code == 200
        assert response.cache_control.no_store and response.cache_control.private
        assert {m["turn_id"] for m in response.json["history"]} == {"original", "local"}
        assert b"protected.pdf" not in response.data and b"#V#file" not in response.data
        assert parents.find_one({"user_id": OWNER}) == original

        def listed():
            reply = client.get(
                "/von/api/shared_conversations/invites",
                query_string={"status": "accepted", "session_id": SID},
            )
            assert reply.status_code == 200
            rows = reply.json["invites"]
            assert reply.json["total_count"] == len(rows)
            page = sharing.list_accepted_invites_for_user_page(
                user_concept_id=USER, page_size=1
            )
            assert [r["invite_id"] for r in page["invites"]] == [
                r["invite_id"] for r in rows
            ] and not page["has_more"]
            assert (
                sharing.list_accepted_invites_for_user_sessions(
                    user_concept_id=USER, session_ids=[SID]
                )
                == page["invites"]
            )
            assert (
                sharing.get_invite_status_map(session_id=SID, invitee_ids=[USER]) == {}
            )
            return rows

        assert len(listed()) == 1
        with client.session_transaction() as signed:
            signed.pop("organisation_concept_id")
            signed["namespace"] = USER
        assert listed() == []
        with client.session_transaction() as signed:
            signed["organisation_concept_id"] = LAB
            signed["namespace"] = USER + "@lab"
        members[USER].remove(LAB)
        assert listed() == []
        members[USER].add(LAB)
        assert tx.move(OWNER, SID, LAB, NEW)[1] == 200
        assert listed() == []
        with client.session_transaction() as signed:
            signed["organisation_concept_id"] = NEW
            signed["namespace"] = USER + "@other"
        assert len(listed()) == 1

        with client.session_transaction() as signed:
            signed["user_concept_id"] = OWNER
            signed["namespace"] = OWNER + "@other"
        client.get("/von/api/shared_conversations/invites")
        assert sharing.get_invite_status_map(session_id=SID, invitee_ids=[USER]) == {
            USER: "accepted"
        }


@pytest.mark.parametrize("change", ["revoke", "membership", "move"])
def test_signed_stream_drops_queued_event_after_access_changes(
    audience, monkeypatch, change
):
    from flask import Flask

    from src.backend.server.routes.von_routes import von_bp
    from src.backend.services import shared_conversation_stream_service as streams

    coll, members = audience
    tx.create(coll, invitation())
    assert accept(coll)
    monkeypatch.setattr(tx, "enabled", lambda: True)
    monkeypatch.setattr(sharing, "resolve_conversation_owner", lambda **kw: OWNER)
    stream = streams.get_stream_service()
    subscribe = stream.subscribe

    def queued(**kwargs):
        subscriber = subscribe(**kwargs)
        for text in ("visible", "withdrawn"):
            subscriber.event_queue.put(
                streams.TurnEvent("user_turn", SID, text, "user", text, "now")
            )
        subscriber.event_queue.put(None)
        return subscriber

    monkeypatch.setattr(stream, "subscribe", queued)
    app = Flask(__name__)
    app.secret_key = "synthetic-test"
    app.register_blueprint(von_bp, url_prefix="/von")
    with app.test_client() as client:
        with client.session_transaction() as signed:
            signed["user_concept_id"] = USER
            signed["organisation_concept_id"] = LAB
            signed["namespace"] = USER + "@lab"
        with client.get(
            "/von/api/shared_conversations/stream",
            query_string={"session_id": SID},
            buffered=False,
        ) as response:
            assert response.status_code == 200
            assert response.cache_control.no_store
            iterator = iter(response.response)
            assert b"visible" in next(iterator)
            if change == "move":
                assert tx.move(OWNER, SID, LAB, NEW)[1] == 200
            elif change == "membership":
                members[USER].remove(LAB)
            else:
                assert (
                    tx.revoke(coll, {"session_id": SID}, "closed")["revoked_count"] == 1
                )
            assert list(iterator) == []
        assert stream.get_subscriber_count(SID) == 0
