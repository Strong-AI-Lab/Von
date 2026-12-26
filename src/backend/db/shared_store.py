"""Read-only admission for operator-provisioned shared databases and files.

A database is marked while all clients are stopped. Restart every process
after a contract, routing or mount change. Database permissions and
per-record access control remain independently required.
"""

import os
from threading import Lock
from uuid import UUID

from pymongo.errors import PyMongoError
from pymongo.read_concern import ReadConcern
from pymongo.read_preferences import ReadPreference

HOME_ENV = "VON_SHARED_HOME_ID"
MARKER = "von-system/shared-home"
CONTRACT = {
    "_id": "shared",
    "writer_version": 3,
    "transcript_format": "indexed_messages.v1",
    "file_format": "attributes.v1",
}


class SharedStoreError(RuntimeError):
    """The configured storage pair cannot be used by this writer."""


def _verify_files(home):
    from ..services.blob_store import FailoverBlobStore, get_blob_store_from_env

    try:
        store = get_blob_store_from_env()
        # A transport failover must never silently select another home.
        routes = store.routes if isinstance(store, FailoverBlobStore) else (store,)
        for route in routes:
            if route.get_bytes(MARKER) != home.encode("ascii"):
                raise SharedStoreError("Shared file store belongs to another home.")
    except SharedStoreError:
        raise
    except Exception:  # noqa: BLE001 - redact backend and credential errors
        raise SharedStoreError("Cannot verify the shared file store.") from None


def verify(db, home):
    """Accept legacy operation only when neither side requests sharing."""
    try:
        contracts = db["von_storage_contract"].with_options(
            read_preference=ReadPreference.PRIMARY, read_concern=ReadConcern("majority")
        )
        record = contracts.find_one({"_id": "shared"})
    except PyMongoError:
        raise SharedStoreError("Cannot read the database storage contract.") from None
    if record is None and home is None:
        return
    try:
        valid = isinstance(home, str) and str(UUID(home)) == home
    except ValueError:
        valid = False
    if not valid or not record or record.get("home_id") != home:
        raise SharedStoreError("Missing or mismatched shared database home.")
    if type(record.get("writer_version")) is not int or record != {
        **CONTRACT,
        "home_id": home,
    }:
        raise SharedStoreError("Unsupported shared storage version or format.")
    try:
        server = db.command("hello")
    except PyMongoError:
        raise SharedStoreError("Cannot verify shared database topology.") from None
    # Transactions require MongoDB 4.0 on replica sets or 4.2 on shards.
    sharded = server.get("msg") == "isdbgrid"
    if (
        not (server.get("setName") or sharded)
        or server.get("logicalSessionTimeoutMinutes") is None
        or server.get("maxWireVersion", 0) < (8 if sharded else 7)
    ):
        raise SharedStoreError("Shared storage requires transaction support.")
    _verify_files(home)


_lock = Lock()
_checked = None


def admit(db):
    """Check once per process, client, database and binding, including reconnects."""
    global _checked
    binding = (os.getpid(), db.name, os.environ.get(HOME_ENV))
    with _lock:
        if _checked is None or _checked[0] is not db.client or _checked[1] != binding:
            _checked = None
            verify(db, binding[-1])
            _checked = (db.client, binding)
    return db


def check_startup():
    """Explicitly shared web instances must fail before starting background work."""
    if HOME_ENV in os.environ:
        from .mongo_client import get_db

        if get_db() is None:
            raise SharedStoreError("Shared database unavailable.")
