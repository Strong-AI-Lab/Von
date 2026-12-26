"""Atomic audience changes for conversations in a shared database.

Every writer touches the same parent, including inserts into the invitation
collection. MongoDB snapshot reads alone cannot detect a new invitation.
"""

import logging
import os
from contextlib import ExitStack
from datetime import UTC, datetime

import pymongo
from pymongo.errors import PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

from ..db.shared_store import HOME_ENV
from .namespace_service import derive_namespace_for_actor
from .ontology_authority_membership_coordination_service import (
    OntologyMutationResourceBusy,
    ontology_authority_membership_mutation_barrier,
    organisation_membership_scope_barrier,
)
from .organisation_membership_service import (
    is_user_member_of_organisation,
)

logger = logging.getLogger(__name__)
_ACTIVE = {"$in": ["pending", "accepted"]}


class ConversationUnavailable(RuntimeError):
    def __init__(self):
        super().__init__("Conversation not found")


def enabled():
    return HOME_ENV in os.environ


def _transaction(invites, operation):
    with pymongo.timeout(10), invites.database.client.start_session() as tx:
        return tx.with_transaction(
            operation,
            read_concern=ReadConcern("snapshot"),
            write_concern=WriteConcern("majority"),
        )


def _parent(invites, tx, owner, sid, org):
    namespace = derive_namespace_for_actor(owner, org)
    if not namespace or not isinstance(sid, str) or not sid.strip():
        raise ConversationUnavailable
    rows = list(
        invites.database.chat_history.find(
            {"session_id": sid, "user_id": owner},
            {
                "namespace": 1,
                "organisation_concept_id": 1,
                "conversation_acl_revision": 1,
                "trashed_at": 1,
                "trashed": 1,
            },
            session=tx,
        ).limit(2)
    )
    if len(rows) != 1:
        raise ConversationUnavailable
    row = rows[0]
    if (
        row.get("namespace") != namespace
        or row.get("organisation_concept_id") not in (None, org)
        or row.get("trashed_at") is not None
        or row.get("trashed")
    ):
        raise ConversationUnavailable
    return row


def _write_parent(invites, tx, parent, changes=None):
    result = invites.database.chat_history.update_one(
        {"_id": parent["_id"], "namespace": parent["namespace"]},
        {"$inc": {"conversation_acl_revision": 1}, **(changes or {})},
        session=tx,
    )
    if result.matched_count != 1:
        raise ConversationUnavailable


def _members(owner, recipient, org):
    if not org or not owner or not recipient or owner == recipient:
        return False
    try:
        return is_user_member_of_organisation(
            owner, org
        ) and is_user_member_of_organisation(recipient, org)
    except ValueError:
        return False


def _grant(invites, doc, operation):
    owner = doc.get("conversation_owner_user_id")
    recipient = doc.get("invitee_user_id")
    org = doc.get("organisation_concept_id")
    if not all(isinstance(x, str) and x for x in (owner, recipient, org)):
        raise ConversationUnavailable
    with ExitStack() as locks:
        for user in sorted({owner, recipient}):
            locks.enter_context(organisation_membership_scope_barrier(user, org))
        if not _members(owner, recipient, org):
            raise ConversationUnavailable

        def commit(tx):
            parent = _parent(invites, tx, owner, doc["session_id"], org)
            return operation(tx, parent)

        return _transaction(invites, commit)


def create(invites, invitation):
    """Only the current owner can add a new member to this audience."""
    owner = invitation["inviter_user_id"]
    doc = {
        **invitation,
        "conversation_owner_user_id": owner,
        "conversation_owner_source": "owner",
        "status": "pending",
    }

    def insert(tx, parent):
        if "_id" in doc:
            prior = invites.find_one({"_id": doc["_id"]}, {"_id": 0}, session=tx)
            if prior:
                return {"invite": prior, "created": False}
        existing = invites.find_one(
            {
                "session_id": doc["session_id"],
                "invitee_user_id": doc["invitee_user_id"],
                "status": _ACTIVE,
            },
            {"_id": 0},
            session=tx,
        )
        if existing:
            if any(
                existing.get(k) != doc[k]
                for k in ("conversation_owner_user_id", "organisation_concept_id")
            ):
                raise ConversationUnavailable
            return {"invite": existing, "created": False}
        _write_parent(invites, tx, parent)
        invites.insert_one(dict(doc), session=tx)
        return {"invite": {k: v for k, v in doc.items() if k != "_id"}, "created": True}

    return _grant(invites, doc, insert)


def respond(invites, match, update, org):
    if not org:
        return None
    pending = invites.find_one({**match, "organisation_concept_id": org})
    if not pending:
        return None

    def change(tx, parent):
        exact = {
            **match,
            **{
                k: pending[k]
                for k in (
                    "_id",
                    "session_id",
                    "conversation_owner_user_id",
                    "organisation_concept_id",
                )
            },
        }
        row = invites.find_one_and_update(
            exact,
            {"$set": update},
            projection={"_id": 0},
            return_document=pymongo.ReturnDocument.AFTER,
            session=tx,
        )
        if row:
            _write_parent(invites, tx, parent)
        return row

    try:
        return _grant(invites, pending, change)
    except ConversationUnavailable:
        return None


def accepted(invites, actor, sid, org):
    if not org:
        return None

    def read(tx):
        row = invites.find_one(
            {
                "session_id": sid,
                "invitee_user_id": actor,
                "organisation_concept_id": org,
                "status": "accepted",
            },
            {"_id": 0},
            session=tx,
        )
        if not row:
            return None
        owner = row.get("conversation_owner_user_id")
        if not _members(owner, actor, org):
            return None
        _parent(invites, tx, owner, sid, org)
        return row

    try:
        return _transaction(invites, read)
    except ConversationUnavailable:
        return None


def move(owner, sid, source, target, *, preview=False):
    """Move one exact source. Pending recipients have not agreed to a new scope."""
    from .shared_conversation_service import _get_collection

    invites = _get_collection()
    if invites is None:
        return {"error": "Invitations unavailable"}, 503
    destination = derive_namespace_for_actor(owner, target)
    if not target or not destination:
        return {"error": "Invalid target organisation"}, 400

    def migrate(tx):
        parent = _parent(invites, tx, owner, sid, source)
        if source == target:
            return {"status": "ok", "namespace": destination}
        now = datetime.now(UTC)
        revoked, retained, removed = [], [], []
        active = invites.find({"session_id": sid, "status": _ACTIVE}, session=tx)
        for row in active:
            if row.get("conversation_owner_user_id") != owner:
                raise ConversationUnavailable
            user = row.get("invitee_user_id")
            if (
                source
                and row.get("organisation_concept_id") == source
                and row["status"] == "accepted"
                and eligible(user)
            ):
                retained.append(row["_id"])
            else:
                revoked.append(row["_id"])
                removed.append(user)
        result = {
            "session_id": sid,
            "previous_namespace": parent["namespace"],
            "previous_organisation_concept_id": source,
            "namespace": destination,
            "organisation_concept_id": target,
            "reindex_required": True,
        }
        if preview:
            return {**result, "status": "preview", "invites_to_revoke": removed}
        for ids, fields in (
            (
                revoked,
                {
                    "status": "revoked",
                    "revoked_at": now,
                    "revoke_reason": "conversation_moved",
                },
            ),
            (retained, {"organisation_concept_id": target}),
        ):
            if ids:
                changed = invites.update_many(
                    {"_id": {"$in": ids}, "status": _ACTIVE},
                    {"$set": {**fields, "updated_at": now}},
                    session=tx,
                )
                if changed.matched_count != len(ids):
                    raise ConversationUnavailable
        _write_parent(
            invites,
            tx,
            parent,
            {
                "$set": {
                    "namespace": destination,
                    "organisation_concept_id": target,
                    "previous_namespace": parent["namespace"],
                    "previous_organisation_concept_id": source,
                    "moved_at": now,
                    "moved_by": owner,
                },
                "$unset": {
                    "rag_indexed_success": "",
                    "rag_indexed_failed": "",
                    "rag_indexed_at": "",
                },
            },
        )
        return {
            **result,
            "status": "moved",
            "matched": True,
            "updated": True,
            "invites_revoked": len(revoked),
            "revoked_invitee_ids": removed,
        }

    def eligible(user):
        if not isinstance(user, str) or not user:
            return False
        try:
            return is_user_member_of_organisation(user, target) and (
                not source or is_user_member_of_organisation(user, source)
            )
        except ValueError:
            return False

    try:
        with ontology_authority_membership_mutation_barrier():
            if not eligible(owner):
                return {"error": "Organisation membership required"}, 403
            result = _transaction(invites, migrate)
    except ConversationUnavailable:
        return {"error": "Conversation not found"}, 404
    except OntologyMutationResourceBusy:
        return {"error": "Organisation membership is changing"}, 409
    except (ValueError, PyMongoError, RuntimeError):
        return {
            "error": "Move unconfirmed. Check the conversation before retrying."
        }, 503
    if result["status"] == "moved":
        from .episode_logging_service import log_episode

        try:
            log_episode(
                episode_type="conversation_moved",
                actor_user_id=owner,
                organisation_concept_id=target,
                session_id=sid,
                payload={
                    "from_organisation": source,
                    "to_organisation": target,
                    "invites_revoked": result["invites_revoked"],
                },
                status="moved",
            )
        except Exception:
            logger.exception("Could not log committed conversation move")
    return result, 200


def revoke(invites, query, reason):
    def commit(tx):
        ids, invite_ids = [], []
        for row in invites.find(
            query, {"invitee_user_id": 1, "invite_id": 1}, session=tx
        ):
            invite_ids.append(row.get("invite_id"))
            ids.append(row.get("invitee_user_id"))
        # Also serialise an empty revocation with a competing first invite.
        invites.database.chat_history.update_many(
            {"session_id": query["session_id"]},
            {"$inc": {"conversation_acl_revision": 1}},
            session=tx,
        )
        now = datetime.now(UTC)
        result = invites.update_many(
            query,
            {
                "$set": {
                    "status": "revoked",
                    "revoked_at": now,
                    "updated_at": now,
                    "revoke_reason": reason,
                }
            },
            session=tx,
        )
        if result.matched_count != len(ids):
            raise ConversationUnavailable
        return {"revoked_count": len(ids), "invitee_ids": ids, "invite_ids": invite_ids}

    return _transaction(invites, commit)


def stream_binding(actor, owner, sid, org):
    """Pin an open stream to one parent, workspace and audience revision."""
    from .shared_conversation_service import _get_collection

    def read(tx):
        parent = _parent(coll, tx, owner, sid, org)
        if org and not is_user_member_of_organisation(owner, org):
            return None
        if actor != owner:
            if not org or not is_user_member_of_organisation(actor, org):
                return None
            if not coll.find_one(
                {
                    "session_id": sid,
                    "invitee_user_id": actor,
                    "status": "accepted",
                    "conversation_owner_user_id": owner,
                    "organisation_concept_id": org,
                },
                {"_id": 1},
                session=tx,
            ):
                return None
        return parent["_id"], parent.get("conversation_acl_revision"), org

    try:
        coll = _get_collection()
        if coll is None or not owner:
            return None
        return _transaction(coll, read)
    except (RuntimeError, ValueError, PyMongoError):
        return None


def visible_invites(invites, query, *, limit=None, page_pipeline=None):
    """Filter before counting or paging, including for Personal and stale grants."""
    from ..security.access_control import (
        get_authenticated_user_concept_id,
        get_effective_organisation_concept_id,
    )

    actor = get_authenticated_user_concept_id()
    org = get_effective_organisation_concept_id()
    if not actor or not org:
        return []
    if actor not in (query.get("invitee_user_id"), query.get("inviter_user_id")):
        return []
    scope = {**query, "organisation_concept_id": org}
    if scope.get("inviter_user_id") == actor:
        scope["conversation_owner_user_id"] = actor

    def read(tx):
        if page_pipeline is None:
            rows = invites.find(scope, {"_id": 0}, session=tx).sort("updated_at", -1)
        else:
            rows = invites.aggregate([{"$match": scope}, *page_pipeline], session=tx)
        visible = []
        membership = {}

        def member(user):
            if not isinstance(user, str) or not user:
                return False
            if user not in membership:
                try:
                    membership[user] = is_user_member_of_organisation(user, org)
                except ValueError:
                    membership[user] = False
            return membership[user]

        for row in rows:
            owner = row.get("conversation_owner_user_id")
            if not member(owner) or not member(row.get("invitee_user_id")):
                continue
            try:
                _parent(invites, tx, owner, row.get("session_id"), org)
            except ConversationUnavailable:
                continue
            visible.append(row)
            if limit and len(visible) >= limit:
                break
        return visible

    return _transaction(invites, read)
