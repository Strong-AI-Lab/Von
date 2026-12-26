"""Persistence contract for an operator-confirmed continuation after worker loss."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from bson import BSON

MODE = "operator_effect_reconciliation"
REASON = "effects_reconciled"
SCHEMA = "workflow_effect_reconciliation_receipt.v1"
_OWNER_FIELDS = (
    "instance_id",
    "workflow_id",
    "user_id",
    "org_id",
    "namespace",
    "task_ownership_key",
    "task_ownership_active",
    "claim_token",
)
_CHECKPOINT_FIELDS = (*_OWNER_FIELDS, "current_state", "step_index", "workflow_data")


def _digest(receipt):
    # Retain the original v1 canonical JSON encoding for receipt readers.
    return hashlib.sha256(json.dumps(receipt, sort_keys=True).encode()).hexdigest()


def _snapshot(row):
    return {field: row.get(field) for field in _CHECKPOINT_FIELDS}


def _match_snapshot(row):
    # Payloads are data, even when a top-level key resembles a query operator.
    return {field: {"$eq": value} for field, value in _snapshot(row).items()}


def _checkpoint_hash(row):
    # Use the persisted BSON types and datetime precision, including blob refs.
    return hashlib.sha256(BSON.encode(_snapshot(row))).hexdigest()


def _valid_ids(ids):
    return (
        isinstance(ids, list)
        and bool(ids)
        and all(isinstance(item, str) and item.strip() for item in ids)
        and len(ids) == len(set(ids))
    )


def confirm(manager, instance_id, *, ids, token, evidence, state, data, step, now):
    if not (
        _valid_ids(ids)
        and isinstance(data, dict)
        and all(
            isinstance(s, str) and s.strip()
            for s in (instance_id, token, evidence, state)
        )
        and type(step) is int
        and step >= 0
    ):
        raise ValueError("effect_reconciliation_requires_evidence_and_checkpoint")
    coll = manager._get_instances_collection()
    if coll is None:
        return False
    eligible = {
        "instance_id": instance_id,
        "claim_token": token,
        "task_ownership_active": True,
        "status": {"$in": ["running", "paused"]},
        "manual_resume_required": {"$ne": True},
        "$or": [{"lock_expires_at": None}, {"lock_expires_at": {"$lte": now}}],
        "uncheckpointed_effects.effect_id": {"$all": ids},
        "uncheckpointed_effects": {"$size": len(ids)},
    }
    row = coll.find_one(eligible)
    if not row or not row.get("task_ownership_key"):
        return False
    checkpoint = {
        "current_state": state,
        "step_index": step,
        "workflow_data": manager._compact_instance_payload_field(
            data,
            field="workflow_data",
            instance_id=instance_id,
            workflow_id=row["workflow_id"],
            namespace=row.get("namespace"),
        ),
    }
    proof = {
        "schema_version": SCHEMA,
        "effect_ids": ids,
        "evidence": evidence,
        "reconciled_at": now.isoformat(),
        "checkpoint_sha256": _checkpoint_hash({**row, **checkpoint}),
    }
    pause = manager._checkpoint_pause_receipt(
        instance_id=instance_id,
        workflow_id=row["workflow_id"],
        current_state=state,
        step_index=step,
        reason_code=REASON,
        request_sha256=_digest(proof),
        pause_mode=MODE,
        paused_at=now,
        claim_token=token,
    )
    # A late observation or an ownership change requires a fresh review.
    eligible.update(_match_snapshot(row))
    eligible["uncheckpointed_effects"] = row["uncheckpointed_effects"]
    changes = {
        **checkpoint,
        "effect_reconciliation_receipt": proof,
        "checkpoint_pause_receipt": pause,
        "uncheckpointed_effects": [],
        "status": "paused",
        "manual_resume_required": True,
        "locked_by": None,
        "lock_expires_at": None,
        "completed_at": None,
        "progress_message": "Effects confirmed. Awaiting explicit resume.",
        "progress_updated_at": now,
    }
    return coll.update_one(eligible, {"$set": changes}).modified_count == 1


def resume_conditions(manager, instance, pause) -> dict[str, Any] | None:
    """Return predicates for the final atomic update, or refuse the resume."""
    coll = manager._get_instances_collection()
    if coll is None:
        return None
    row = coll.find_one({"instance_id": instance.instance_id})
    if (
        not row
        or not row.get("task_ownership_active")
        or not row.get("task_ownership_key")
    ):
        return None
    proof = row.get("effect_reconciliation_receipt")
    token = row.get("claim_token")
    if (
        not isinstance(proof, dict)
        or proof.get("schema_version") != SCHEMA
        or not _valid_ids(proof.get("effect_ids"))
        or not isinstance(proof.get("evidence"), str)
        or not proof["evidence"].strip()
        or not isinstance(token, str)
        or not token
        or token != instance.claim_token
        or pause.get("claim_token_sha256") != hashlib.sha256(token.encode()).hexdigest()
        or pause.get("reason_code") != REASON
        or pause.get("paused_at") != proof.get("reconciled_at")
        or row.get("checkpoint_pause_receipt") != pause
        or row.get("current_state") != instance.current_state
        or row.get("step_index") != instance.step_index
        or row.get("locked_by") is not None
        or row.get("uncheckpointed_effects") != []
    ):
        return None
    try:
        if pause.get("request_sha256") != _digest(proof):
            return None
    except (TypeError, ValueError):
        return None
    # Existing v1 confirmations predate the additional snapshot field.
    if "checkpoint_sha256" in proof and proof["checkpoint_sha256"] != _checkpoint_hash(
        row
    ):
        return None
    return {
        **_match_snapshot(row),
        "locked_by": None,
        "lock_expires_at": None,
        "checkpoint_pause_receipt": pause,
        "effect_reconciliation_receipt": proof,
        "uncheckpointed_effects": [],
    }
