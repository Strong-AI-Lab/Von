"""Operator setup is additive, explicit and separate from uploading a file."""

import json
import sys

import mongomock
import pytest

from src.backend.db.mongo_client import get_db
from src.backend.utilities import provision_file_uploads as setup


@pytest.fixture
def concepts(isolated_window_session_db):
    db = get_db()
    assert isinstance(db.client, mongomock.MongoClient)
    assert db.concepts.count_documents({}) == 0
    return db.concepts


def test_setup_preview_approval_retry_and_no_reparenting(concepts, monkeypatch, capsys):
    def run(*args):
        monkeypatch.setattr(sys, "argv", ["provision_file_uploads", *args])
        assert setup.main() == 0
        return json.loads(capsys.readouterr().out)

    orphan = {"concept_id": "#V#unrelated", "relationships": {}}
    concepts.insert_one(orphan)
    expected = ["#V#thing", "#V#computer_file_copy"]
    assert run() == {"ready": False, "missing": expected, "parent": "#V#thing"}
    with pytest.raises(SystemExit, match="2"):
        run("--apply")
    assert concepts.count_documents({}) == 1
    assert run("--apply", "--approved") == {
        "ready": True,
        "created": expected,
        "missing": [],
    }
    assert concepts.find_one({"concept_id": "#V#unrelated"}) == orphan
    assert run("--apply", "--approved") == {"ready": True, "missing": []}
    assert concepts.count_documents({}) == 3


@pytest.mark.parametrize(
    "key,rel",
    [
        ("#V#computer_file_copy", {"is_an_instance_of": ["#V#thing"]}),
        (
            "#V#computer_file_copy",
            {"is_a_type_of": ["#V#thing"], "#V#specific_to_user": ["#V#private"]},
        ),
        (
            "#V#store_of_information",
            {"is_a_type_of": ["#V#thing"], "specific_to_org": ["#V#lab"]},
        ),
        ("#V#thing", {"is_an_instance_of": ["#V#other"]}),
    ],
)
def test_setup_stops_on_scope_or_kind_conflict(concepts, key, rel):
    conflict = {"concept_id": key, "relationships": rel}
    concepts.insert_one(conflict)
    for apply in (False, True):
        with pytest.raises(setup.FileCopyTypeUnavailable):
            setup.provision_file_uploads(apply=apply, approved=True)
        assert list(concepts.find()) == [conflict]


def test_setup_preserves_existing_information_parent(concepts):
    parent = {
        "concept_id": "#V#store_of_information",
        "relationships": {"is_a_type_of": ["#V#thing"]},
    }
    concepts.insert_one(parent)
    assert setup.provision_file_uploads()["parent"] == parent["concept_id"]
    report = setup.provision_file_uploads(apply=True, approved=True)
    assert report["created"] == ["#V#computer_file_copy"]
    assert concepts.find_one({"concept_id": parent["concept_id"]}) == parent


def test_setup_verifies_partial_creation_before_claiming_success(concepts, monkeypatch):
    create = setup.concept_service.create_concept

    def partial(**kwargs):
        if kwargs["concept_id"] == "#V#thing":
            return create(**kwargs)

    monkeypatch.setattr(setup.concept_service, "create_concept", partial)
    with pytest.raises(RuntimeError, match="Could not verify"):
        setup.provision_file_uploads(apply=True, approved=True)
    assert setup.provision_file_uploads()["missing"] == ["#V#computer_file_copy"]
    monkeypatch.setattr(setup.concept_service, "create_concept", create)
    assert setup.provision_file_uploads(apply=True, approved=True)["ready"]
