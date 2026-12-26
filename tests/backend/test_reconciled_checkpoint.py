"""Operator-confirmed effects must survive a handoff without becoming replayable."""

from datetime import UTC, datetime, timedelta

import pytest

from tests.backend import test_durable_task_ownership as ownership
from tests.backend.test_durable_task_ownership import (
    expire,
    make_instance,
)

manager = ownership.manager


@pytest.fixture
def interrupted(manager):
    make_instance(manager, "job")
    first = manager.find_and_claim_instance("previous")
    ids = [
        manager.begin_claim_effect(
            "job", "previous", first.claim_token, "write", {"item": n}
        )
        for n in (1, 2)
    ]
    expire(manager, first)
    return {
        "expected_effect_ids": ids,
        "expected_claim_token": first.claim_token,
        "evidence": "synthetic owner drained and both writes verified",
        "current_state": "continue",
        "step_index": 2,
        "workflow_data": {"count": 2},
    }


def test_single_explicit_resume(manager, interrupted):
    assert manager.find_and_claim_instance("following") is None
    assert manager.reconcile_claim_effects("job", **interrupted)
    assert not manager.reconcile_claim_effects("job", **interrupted)
    assert manager.find_and_claim_instance("following") is None
    result = manager.resume_instance("job")
    assert result and result["same_instance_resume"]
    assert interrupted["expected_claim_token"] not in str(result)
    assert manager.resume_instance("job") is None
    next_owner = manager.find_and_claim_instance("following")
    assert next_owner.current_state == "continue" and next_owner.workflow_data == {
        "count": 2
    }
    assert next_owner.claim_token != interrupted["expected_claim_token"]
    assert not manager.mark_completed(
        "job", worker_id="previous", claim_token=interrupted["expected_claim_token"]
    )
    assert manager.mark_completed(
        "job", worker_id="following", claim_token=next_owner.claim_token
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("task_ownership_active", False),
        ("status", "cancelled"),
        ("status", "completed"),
        ("claim_token", "different"),
    ],
)
def test_lost_claim_cannot_confirm(manager, interrupted, field, value):
    coll = manager._get_instances_collection()
    coll.update_one({}, {"$set": {field: value}})
    before = coll.find_one({})
    assert not manager.reconcile_claim_effects("job", **interrupted)
    assert before == coll.find_one({})


def test_duplicate_effect_id_cannot_stand_for_missing_write(manager, interrupted):
    interrupted["expected_effect_ids"] = interrupted["expected_effect_ids"][:1] * 2
    with pytest.raises(ValueError):
        manager.reconcile_claim_effects("job", **interrupted)
    assert len(manager.get_instance("job").uncheckpointed_effects) == 2


@pytest.mark.parametrize(
    "field,value",
    [
        ("workflow_data.count", 3),
        ("claim_token", "changed"),
        ("namespace", "other"),
        ("task_ownership_active", False),
        ("effect_reconciliation_receipt.evidence", "edited"),
        ("checkpoint_pause_receipt.pause_mode", "cooperative_checkpoint"),
        ("uncheckpointed_effects", [{"effect_id": "late"}]),
        ("lock_expires_at", datetime.now(UTC) + timedelta(hours=1)),
    ],
)
def test_changed_recovery_cannot_resume(manager, interrupted, field, value):
    assert manager.reconcile_claim_effects("job", **interrupted)
    coll = manager._get_instances_collection()
    coll.update_one({}, {"$set": {field: value}})
    before = coll.find_one({})
    assert manager.resume_instance("job") is None
    assert before == coll.find_one({})


def test_atomic_resume_rechecks_evidence(manager, interrupted, monkeypatch):
    assert manager.reconcile_claim_effects("job", **interrupted)
    coll = manager._get_instances_collection()
    update = manager._find_one_and_update_instance

    def concurrent_change(*args, **kwargs):
        coll.update_one(
            {}, {"$set": {"effect_reconciliation_receipt.evidence": "changed"}}
        )
        return update(*args, **kwargs)

    monkeypatch.setattr(manager, "_find_one_and_update_instance", concurrent_change)
    assert manager.resume_instance("job") is None
    assert coll.find_one({})["manual_resume_required"]


def test_old_confirmation_without_snapshot_still_requires_exact_proof(
    manager, interrupted
):
    import hashlib
    import json

    assert manager.reconcile_claim_effects("job", **interrupted)
    coll = manager._get_instances_collection()
    row = coll.find_one({})
    proof = row["effect_reconciliation_receipt"]
    proof.pop("checkpoint_sha256")
    coll.update_one({}, {"$set": {"effect_reconciliation_receipt": proof}})
    assert manager.resume_instance("job") is None
    old_digest = hashlib.sha256(json.dumps(proof, sort_keys=True).encode()).hexdigest()
    coll.update_one(
        {}, {"$set": {"checkpoint_pause_receipt.request_sha256": old_digest}}
    )
    assert manager.resume_instance("job")["same_instance_resume"]


def test_resume_handler_rechecks_actor_before_changing_ownership(manager, monkeypatch):
    from src.backend.integrations.internal_mcp.catalogue import (
        _workflow_resume_instance,
    )
    from src.backend.security.access_control import override_current_actor

    concepts = manager._get_instances_collection().database.concepts
    monkeypatch.setattr(
        "src.backend.db.mongo_client.get_concepts_collection", lambda: concepts
    )
    monkeypatch.setattr(
        "src.backend.security.access_control.get_concepts_collection", lambda: concepts
    )
    key = manager.create_instance(
        "#V#fixture", user_id="#V#alice", org_id="#V#lab", namespace="#V#alice@lab"
    )
    owner = manager.find_and_claim_instance("first")
    effect = manager.begin_claim_effect(key, "first", owner.claim_token, "write", {})
    expire(manager, owner)
    assert manager.reconcile_claim_effects(
        key,
        expected_effect_ids=[effect],
        evidence="already persisted",
        expected_claim_token=owner.claim_token,
        current_state="continue",
        workflow_data={"count": 1},
        step_index=1,
    )
    with override_current_actor("#V#alice", "#V#lab"):
        assert _workflow_resume_instance(instance_id=key)["error_code"] == "not_found"
    concepts.insert_one({"concept_id": "#V#fixture", "relationships": {}})
    for actor, org in [("#V#bob", "#V#lab"), ("#V#alice", "#V#elsewhere")]:
        with override_current_actor(actor, org):
            denied = _workflow_resume_instance(instance_id=key)
            assert denied["error_code"] == "not_found"
            assert manager.get_instance(key).manual_resume_required
    with override_current_actor("#V#alice", "#V#lab"):
        result = _workflow_resume_instance(instance_id=key)
        assert result.get("same_instance_resume") is True, result
        assert owner.claim_token not in str(result)
