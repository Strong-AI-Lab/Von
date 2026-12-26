"""Exercise two independent synthetic stores and a warmed receiving process."""

import pytest

from src.backend.security.access_control import override_current_actor
from src.backend.services import organisation_membership_service as membership
from src.backend.services import shared_conversation_transactions as transactions
from src.backend.services.knowledge_federation import continuity, service, transport
from tests.backend.test_federation_continuity import find_id, prepare, sync, wire
from tests.backend.test_knowledge_federation import nodes  # noqa: F401

ALICE, LAB = "#V#alice", "#V#lab"


@pytest.fixture
def link(nodes, monkeypatch):  # noqa: F811
    a, b, da, db, _ = prepare(nodes)
    members = {(ALICE, LAB)}
    monkeypatch.setattr(transactions, "enabled", lambda: True)
    monkeypatch.setattr(
        membership, "is_user_member_of_organisation", lambda u, o: (u, o) in members
    )
    sync(a, b, da, db)
    wire(monkeypatch, a, b, da, db)
    return a, b, da, db, members


def test_private_catalogue_follows_workspace_membership_and_trash(link):
    a, b, da, db, members = link

    def visible(org):
        with override_current_actor(ALICE, org):
            return service.search(config=b, db=db, kind="conversation")["results"]

    assert visible(LAB)
    assert not visible(None) and not visible("#V#other")
    members.clear()
    assert not visible(LAB)
    members.add((ALICE, LAB))
    assert visible(LAB)
    fid = find_id(db, "conversation")
    da.chat_history.update_one({"session_id": "meeting"}, {"$set": {"trashed": True}})
    assert not visible(LAB)
    with override_current_actor(ALICE, LAB), pytest.raises(PermissionError):
        continuity.read_conversation(fid)
    assert b"Explain this paper" not in str(sync(a, b, da, db)).encode()


def test_warm_search_requires_current_origin_even_before_lease_expiry(
    link, monkeypatch
):
    a, b, da, db, _ = link

    def hits():
        return service.search(config=b, db=db)["results"]

    with override_current_actor(ALICE, LAB):
        assert len(hits()) == 5
        a["exports"]["dgx"]["conversation_scopes"] = []
        assert not any(row["kind"] == "conversation" for row in hits())
        sync(a, b, da, db)
        assert len(hits()) == 4

        def offline(*args):
            raise TimeoutError

        monkeypatch.setattr(transport, "remote", offline)
        assert [row["audience"] for row in hits()] == ["public"]


@pytest.mark.parametrize(
    "field,value", [("trashed_at", "now"), ("organisation_concept_id", "#V#other")]
)
def test_direct_recall_denies_withdrawn_source_before_sync(link, field, value):
    _, _, da, db, _ = link
    fid = find_id(db, "conversation")
    with override_current_actor(ALICE, LAB):
        assert "Explain this paper" in continuity.read_conversation(fid)["text"]
        da.chat_history.update_one({"session_id": "meeting"}, {"$set": {field: value}})
        with pytest.raises(PermissionError):
            continuity.read_conversation(fid)


def test_new_file_head_during_transfer_discards_old_bytes(link, monkeypatch):
    from src.backend.services import computer_file_copy_service as files

    a, b, da, db, _ = link
    fid = find_id(db, "file_manifest")
    original = transport.remote

    def replaced(*args):
        response = original(*args)
        if "data_base64" in response["payload"]["body"]:
            da.concepts.update_one(
                {"concept_id": "#V#deck"}, {"$set": {"name": "changed"}}
            )
            sync(a, b, da, db)
        return response

    monkeypatch.setattr(
        files,
        "fetch_file_copy_bytes",
        lambda **kw: {"success": True, "data": b"example research artefact"},
    )
    monkeypatch.setattr(transport, "remote", replaced)
    monkeypatch.setattr(
        files,
        "import_bytes_file_copy",
        lambda **kw: pytest.fail("stale file registered"),
    )
    with override_current_actor(ALICE, LAB), pytest.raises(PermissionError):
        continuity.import_file(fid)


def test_unsupported_file_scope_withdraws_manifest_and_download(link, monkeypatch):
    from src.backend.services import computer_file_copy_service as files

    a, b, da, db, _ = link
    fid = find_id(db, "file_manifest")
    da.concepts.update_one(
        {"concept_id": "#V#deck"}, {"$set": {"access_scope": {"mode": "future"}}}
    )
    monkeypatch.setattr(
        files, "fetch_file_copy_bytes", lambda **kw: pytest.fail("read withdrawn file")
    )
    with override_current_actor(ALICE, LAB):
        assert not service.search(kind="file_manifest", config=b, db=db)["results"]
        with pytest.raises(PermissionError):
            continuity.import_file(fid)
    assert "deck.txt" not in str(sync(a, b, da, db))


def test_loss_of_membership_during_read_disallows_org_export(link, monkeypatch):
    _a, b, _da, db, members = link
    original = transport.remote

    def leave(*args):
        response = original(*args)
        members.clear()
        return response

    monkeypatch.setattr(transport, "remote", leave)
    with override_current_actor(ALICE, LAB):
        rows = service.search(config=b, db=db)["results"]
        assert all(
            r["audience"] != "org:" + LAB and r["kind"] != "conversation" for r in rows
        )
