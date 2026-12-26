"""Actor-bound read projection and operator-only exchange orchestration."""

from __future__ import annotations

from datetime import UTC, datetime

from .protocol import apply_snapshot, encode, load_config, make_snapshot
from .source import stable_records

EXPORTS = "knowledge_federation_exports"
REPLICAS = "knowledge_federation_replicas"


def database():
    from ...db.mongo_client import get_db

    db = get_db()
    if db is None:
        raise RuntimeError("federation database unavailable")
    return db


def export_snapshot(config: dict, peer: str, *, db=None) -> dict:
    db = database() if db is None else db
    return make_snapshot(
        db[EXPORTS], config, peer, lambda: stable_records(db, config, peer)
    )


def import_snapshot(config: dict, origin: str, envelope: dict, *, db=None) -> dict:
    db = database() if db is None else db
    return apply_snapshot(db[REPLICAS], config, origin, envelope)


def search(
    *,
    query: str = "",
    limit: int = 50,
    source_concept_id: str | None = None,
    federated_id: str | None = None,
    kind: str | None = None,
    offset: int = 0,
    config: dict | None = None,
    db=None,
) -> dict:
    """Private audience comes exclusively from the already-bound trusted actor.

    Public records need no actor. No argument can select a different reader.
    Origin-local identifiers are never implicitly resolved as local identities.
    """
    from ...security.access_control import (
        get_authenticated_user_concept_id,
        get_effective_organisation_concept_id,
    )

    config = load_config() if config is None else config
    if not 1 <= limit <= 200 or len(query) > 2000 or not 0 <= offset <= 20000:
        raise ValueError("federation query/limit outside bound")
    from .. import shared_conversation_transactions as transactions
    from ..organisation_membership_service import is_user_member_of_organisation
    from .continuity import current_snapshot, source_org

    shared = transactions.enabled()
    audiences = {"public"}
    user, org = (
        get_authenticated_user_concept_id(),
        get_effective_organisation_concept_id(),
    )
    if user:
        audiences.add(f"user:{user}")
        if org and (not shared or is_user_member_of_organisation(user, org)):
            audiences.add(f"org:{org}")
    rows, coverage = [], []
    if not config.get("imports"):
        return {
            "results": [],
            "coverage": [],
            "complete_for": "configured_received_slices_only",
            "global_completeness": False,
            "enabled": False,
        }
    db = database() if db is None else db
    terms = query.casefold().split()
    for origin, settings in config["imports"].items():
        if federated_id and not federated_id.startswith(origin + "/"):
            continue
        if settings.get("enabled") is not True:
            continue
        allowed = {
            a
            for a in settings["audiences"]
            if settings.get("audience_map", {}).get(a) in audiences
        }
        if not allowed:
            continue
        snapshot = db[REPLICAS].find_one({"_id": origin})
        if not snapshot:
            # Do not reveal private origins to actors without their subscription.
            coverage.append({"origin": origin, "state": "not_received"})
            continue
        age = max(
            0,
            (
                datetime.now(UTC) - datetime.fromisoformat(snapshot["checked_at"])
            ).total_seconds(),
        )
        stale = age > settings.get("max_age_seconds", 3600)
        visible = [r for r in snapshot["records"] if r["audience"] in allowed]
        # Expired private replicas are unavailable until an authenticated fresh
        # observation. Public background remains readable but labelled stale.
        if stale:
            visible = [r for r in visible if r["audience"] == "public"]
        state = "stale" if stale else "current"
        if shared and any(row["audience"] != "public" for row in visible):
            verified = current_snapshot(config, origin, snapshot)
            # The round trip can span a membership change, workspace switch,
            # lease expiry or replacement of the local replica.
            if (
                not verified
                or user != get_authenticated_user_concept_id()
                or org != get_effective_organisation_concept_id()
                or (org and not is_user_member_of_organisation(user, org))
                or (
                    datetime.now(UTC) - datetime.fromisoformat(snapshot["checked_at"])
                ).total_seconds()
                > settings.get("max_age_seconds", 3600)
                or not db[REPLICAS].find_one(
                    {
                        "_id": origin,
                        "digest": snapshot["digest"],
                        "generation": snapshot["generation"],
                    },
                    {"_id": 1},
                )
            ):
                visible = [row for row in visible if row["audience"] == "public"]
                state = "private_unverified"
        coverage.append(
            {
                "origin": origin,
                "state": state,
                "source_checked_at": snapshot["checked_at"],
                "received_at": snapshot["received_at"],
                "coverage": "configured_native_scopes_and_explicit_selections",
                "private_reads_expire": True,
            }
        )
        for record in visible:
            if record["kind"] == "conversation":
                claim = record["claim"]
                try:
                    source = source_org(claim["user_id"], claim["namespace"])
                except ValueError:
                    continue
                if source is None:
                    if org is not None:
                        continue
                else:
                    required = settings["audience_map"].get("org:" + source)
                    if (
                        not org
                        or required != "org:" + org
                        or required not in audiences
                        or "org:" + source not in allowed
                    ):
                        continue
            if federated_id and federated_id != f"{origin}/{record['id']}":
                continue
            if kind and kind != record["kind"]:
                continue
            if record["claim"]["status"] != "asserted":
                continue
            if (
                source_concept_id
                and source_concept_id != record["claim"].get("source_id")
                and not any(
                    v.get("source_concept_id") == source_concept_id
                    for v in record["vocabulary"]
                )
            ):
                continue
            text = (
                encode({"claim": record["claim"], "vocabulary": record["vocabulary"]})
                .decode()
                .casefold()
            )
            if not all(term in text for term in terms):
                continue
            rows.append(
                {
                    **record,
                    "origin": origin,
                    "federated_id": f"{origin}/{record['id']}",
                    "replica_observed_at": snapshot["checked_at"],
                    "stale": stale,
                    "local_audience": settings["audience_map"][record["audience"]],
                    "canonical_publication": False,
                    "execution_authority": False,
                }
            )
    rows.sort(
        key=lambda row: (
            str(row["claim"].get("updated_at") or ""),
            row["federated_id"],
        ),
        reverse=True,
    )
    total = len(rows)
    page = rows[offset : offset + limit]
    return {
        "results": page,
        "returned": len(page),
        "truncated": offset + limit < total,
        "next_offset": offset + limit if offset + limit < total else None,
        "pagination_consistency": "live view; concurrent reconciliation may change page order",
        "local_only": [
            "editable conversation originals",
            "task and workflow execution",
            "unsubscribed or unsupported source content",
        ],
        "coverage": coverage,
        "complete_for": "configured_received_slices_only",
        "global_completeness": False,
        "enabled": True,
        "identity_semantics": "source IDs are origin-qualified; no automatic local identity merge",
    }
