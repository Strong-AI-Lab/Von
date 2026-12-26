"""Exercise the actual event producer, duplicate path and worker claim handoff."""

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock

import mongomock
import pytest

from src.backend.services import workflow_event_integration_service as events
from src.backend.workflows.durable import instance_manager as im
from src.backend.workflows.durable import worker
from src.backend.workflows.durable import workflow_instance_submission_service as submit

FLOW = "#V#synthetic_job"
TASK = "#V#synthetic_task"


def configure(monkeypatch, db):
    monkeypatch.setattr(im, "get_db", lambda: db)
    monkeypatch.setattr(im, "get_configured_min_worker_build", lambda: None)
    manager = im.WorkflowInstanceManager()
    for name in ("_record_durable_episode_start", "_broadcast_instance"):
        monkeypatch.setattr(manager, name, lambda *a, **kw: None)
    monkeypatch.setenv("VON_EVENT_WORKFLOW_INTEGRATION_ENABLE", "1")
    monkeypatch.setenv("VON_DURABLE_WORKFLOWS_ENABLE", "1")
    monkeypatch.setattr(events, "get_instance_manager", lambda: manager)
    monkeypatch.setattr(
        events,
        "_resolve_bindings_for_event",
        lambda kind: [{"workflow_id": FLOW, "event_type": kind, "enabled": True}],
    )
    monkeypatch.setattr(
        events, "_workflow_background_launch_policy_for_id", lambda _: (None, "")
    )
    monkeypatch.setattr(
        submit,
        "verify_workflow_runnable",
        lambda *a, **kw: submit.WorkflowRunnableVerification(
            FLOW, True, True, True, False, (), (), (), (), ()
        ),
    )
    monkeypatch.setattr(
        submit,
        "_resolve_submission_launch_inputs",
        lambda **kw: (
            SimpleNamespace(states={}, workflow_id=FLOW),
            SimpleNamespace(
                diagnostics={}, resolved_inputs={}, unresolved_required_inputs=()
            ),
        ),
    )
    return manager


@pytest.fixture
def manager(monkeypatch):
    db = mongomock.MongoClient(tz_aware=True).jobs
    monkeypatch.setattr(im, "_ensure_indexes", lambda: None)
    db.workflow_instances.create_index(
        "event_idempotency_key",
        unique=True,
        name="event_idempotency_key_unique",
        partialFilterExpression={"event_idempotency_key": {"$exists": True}},
    )
    return configure(monkeypatch, db)


def produce(user="#V#alice", org="#V#lab", task=TASK):
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=task, created_by_concept_id=user, organisation_concept_id=org
    )
    assert result["success"] and result.get("instance_id"), str(result)
    return result


def test_retry_stays_in_producer_scope(manager):
    jobs = [produce(), produce(org=None), produce(org="#V#other"), produce("#V#bob")]
    assert len({job["instance_id"] for job in jobs}) == 4
    assert len({job["idempotency_key"] for job in jobs}) == 4
    assert produce()["instance_id"] == jobs[0]["instance_id"]
    assert produce("#V#bob")["instance_id"] == jobs[3]["instance_id"]
    assert produce(task=TASK + "_next")["triggered"]
    assert manager._get_instances_collection().count_documents({}) == 5


def test_legacy_event_is_reused_only_in_original_scope(manager):
    job = produce()
    coll = manager._get_instances_collection()
    legacy = events._build_event_idempotency_key(
        workflow_id=FLOW, event_type=events.EVENT_TYPE_TASK_CREATED, event_id=TASK
    )
    coll.update_one({}, {"$set": {"event_idempotency_key": legacy}})
    replay = produce()
    assert replay["instance_id"] == job["instance_id"]
    assert replay["idempotency_key"] == legacy
    assert produce(org=None)["instance_id"] != job["instance_id"]
    assert coll.count_documents({}) == 2


@pytest.mark.parametrize(
    "changed",
    [
        {"user_id": "#V#bob"},
        {"org_id": None},
        {"namespace": "#V#alice"},
        {"source_event_type": "other"},
        {"source_event_id": "other"},
        {"workflow_id": "#V#different"},
        {"schedule_id": "other"},
    ],
)
@pytest.mark.parametrize("race", [False, True])
def test_explicit_key_does_not_grant_reuse(manager, changed, race, monkeypatch):
    job = produce()
    coll = manager._get_instances_collection()
    if race:
        # Simulate insertion by a concurrent sender after the first lookup.
        original = coll.find_one
        monkeypatch.setattr(coll, "find_one", Mock(side_effect=[None, original({})]))
    request = {
        "workflow_id": FLOW,
        "user_id": "#V#alice",
        "org_id": "#V#lab",
        "namespace": "#V#alice@lab",
        "source_event_type": events.EVENT_TYPE_TASK_CREATED,
        "source_event_id": TASK,
        "event_idempotency_key": job["idempotency_key"],
    }
    with pytest.raises(ValueError, match="^event_binding_mismatch$"):
        manager.create_instance_for_event(**{**request, **changed})
    assert coll.count_documents({}) == 1


def poller(manager):
    obj = worker.DurableWorkflowWorker(
        "poller",
        instance_manager=manager,
        registry=worker.ActionRegistry(),
        definition_loader=lambda *_: None,
        batch_size=3,
        live_load_getter=lambda: 0,
    )
    obj._running = True
    return obj


def test_start_failure_cannot_heartbeat_a_phantom_job(manager, monkeypatch):
    job = produce()
    obj = poller(manager)
    monkeypatch.setattr(
        worker.threading.Thread, "start", Mock(side_effect=RuntimeError("capacity"))
    )
    with pytest.raises(RuntimeError, match="capacity"):
        obj._poll_once()
    assert not obj._current_instances and not obj._current_claim_tokens
    assert (
        manager.find_and_claim_instance("replacement").instance_id == job["instance_id"]
    )


def test_busy_local_slot_cannot_strand_reclaimed_job(manager, monkeypatch):
    key = produce()["instance_id"]
    obj = poller(manager)
    old = manager.find_and_claim_instance("poller")
    obj._current_instances[key] = Mock()
    obj._current_claim_tokens[key] = old.claim_token
    manager._get_instances_collection().update_one(
        {"instance_id": key},
        {"$set": {"lock_expires_at": datetime.now(UTC) - timedelta(seconds=1)}},
    )
    monkeypatch.setattr(obj, "_record_worker_heartbeat", lambda: None)
    obj._poll_once()
    assert obj._current_claim_tokens[key] == old.claim_token
    replacement = manager.find_and_claim_instance("replacement")
    assert replacement and replacement.instance_id == key
    assert not manager.release_lock(key, "poller", claim_token=old.claim_token)


def test_released_job_honours_ready_time_and_other_requirements(manager):
    key = produce()["instance_id"]
    coll = manager._get_instances_collection()
    query = {"instance_id": key}
    coll.update_one(
        query,
        {
            "$set": {
                "status": "paused",
                "resume_not_before": datetime.now(UTC) + timedelta(hours=1),
            }
        },
    )
    assert manager.find_and_claim_instance("early") is None
    coll.update_one(
        query,
        {
            "$set": {
                "resume_not_before": None,
                "additional_min_worker_build": "unsupported",
            }
        },
    )
    assert manager.find_and_claim_instance("ineligible") is None
    coll.update_one(query, {"$unset": {"additional_min_worker_build": ""}})
    assert manager.find_and_claim_instance("eligible").instance_id == key


def test_unavailable_lookup_cannot_duplicate_a_legacy_job(manager, monkeypatch):
    produce()
    coll = manager._get_instances_collection()
    coll.update_one({}, {"$set": {"event_idempotency_key": "evt:legacy"}})
    monkeypatch.setattr(
        manager, "get_event_instance", Mock(side_effect=RuntimeError("offline"))
    )
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=TASK,
        created_by_concept_id="#V#alice",
        organisation_concept_id="#V#lab",
    )
    assert not result["success"] and not result.get("instance_id")
    assert coll.count_documents({}) == 1


@pytest.mark.parametrize("wrong", ["nonunique", "partial"])
def test_invalid_deduplication_index_blocks_submission(manager, wrong):
    coll = manager._get_instances_collection()
    coll.drop_index("event_idempotency_key_unique")
    coll.create_index(
        "event_idempotency_key",
        name="event_idempotency_key_unique",
        unique=wrong != "nonunique",
        partialFilterExpression={"status": "completed"},
    )
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=TASK,
        created_by_concept_id="#V#alice",
        organisation_concept_id="#V#lab",
    )
    assert not result["success"] and not result.get("instance_id")
    assert coll.count_documents({}) == 0
    assert coll.index_information()["event_idempotency_key_unique"][
        "partialFilterExpression"
    ] == {"status": "completed"}


@pytest.mark.parametrize("user,org", [("#V#bob", "#V#lab"), ("#V#alice", "#V#other")])
def test_namespace_cannot_override_retry_owner(manager, user, org):
    owner = produce()
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=TASK,
        created_by_concept_id=user,
        organisation_concept_id=org,
        namespace="#V#alice@lab",
    )
    assert owner["instance_id"] not in str(result)
    assert not result["success"]
    assert manager._get_instances_collection().count_documents({}) == 1


def test_cadence_hold_does_not_identify_foreign_job(manager, monkeypatch):
    owner = produce()
    monkeypatch.setattr(
        events,
        "_workflow_background_launch_policy_for_id",
        lambda _: (
            {
                "enabled": True,
                "min_interval_seconds": 300,
                "scope": "global_per_server",
                "applies_to_sources": ["event"],
            },
            "test",
        ),
    )
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=TASK,
        created_by_concept_id="#V#bob",
        organisation_concept_id="#V#lab",
    )
    assert result["reason"] == "workflow_cadence_limited"
    assert owner["instance_id"] not in str(result)
    assert manager._get_instances_collection().count_documents({}) == 1


def test_unprovisioned_store_cannot_accept_unprotected_event(manager):
    coll = manager._get_instances_collection()
    coll.drop_index("event_idempotency_key_unique")
    with pytest.raises(RuntimeError, match="event_idempotency_index_unavailable"):
        manager.create_instance_for_event(
            FLOW,
            user_id="#V#alice",
            org_id=None,
            namespace="#V#alice",
            event_idempotency_key="test:event",
            source_event_type="test",
            source_event_id="event",
        )
    assert coll.count_documents({}) == 0


def test_reject_damaged_receipt_without_reissuing_job(manager):
    job = produce()
    coll = manager._get_instances_collection()
    coll.update_one({}, {"$set": {"event_idempotency_key": "other-event"}})
    result = events.maybe_launch_task_created_workflow(
        task_concept_id=TASK,
        created_by_concept_id="#V#alice",
        organisation_concept_id="#V#lab",
    )
    assert not result["success"] and job["instance_id"] not in str(result)
    assert coll.count_documents({}) == 1
