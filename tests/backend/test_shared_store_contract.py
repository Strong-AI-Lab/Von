"""Admission requires one compatible database and file home, without writes."""

from uuid import uuid4

import mongomock
import pytest

from src.backend.db import mongo_client
from src.backend.db import shared_store as shared
from src.backend.services import blob_store


def mark(store, value):
    path = store.root_dir / shared.MARKER
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value)


def database(monkeypatch):
    db = mongomock.MongoClient().test_shared
    assert isinstance(db.client, mongomock.MongoClient)
    monkeypatch.setattr(
        db,
        "command",
        lambda name: {
            "setName": "lab",
            "logicalSessionTimeoutMinutes": 30,
            "maxWireVersion": 25,
        },
    )
    return db


@pytest.fixture
def paired(tmp_path, monkeypatch):
    db = database(monkeypatch)
    home = str(uuid4())
    store = blob_store.LocalBlobStore(tmp_path)
    mark(store, home.encode())
    monkeypatch.setattr(blob_store, "get_blob_store_from_env", lambda: store)
    db.von_storage_contract.insert_one({**shared.CONTRACT, "home_id": home})
    return db, home, store


def test_unmarked_db_does_not_opt_in_or_initialise_storage(monkeypatch):
    db = database(monkeypatch)
    shared.verify(db, None)
    with pytest.raises(shared.SharedStoreError):
        shared.verify(db, str(uuid4()))
    assert db.list_collection_names() == []


@pytest.mark.parametrize(
    "changed",
    [
        {"writer_version": True},
        {"writer_version": 0},
        {"writer_version": 1},
        {"writer_version": 2},
        {"writer_version": 4},
        {"file_format": "attributes.v2"},
        {"transcript_format": "future"},
        {"unknown_requirement": True},
        {"home_id": "other"},
    ],
)
def test_unknown_contract_refused_without_modification(paired, changed):
    db, home, _ = paired
    db.von_storage_contract.update_one({}, {"$set": changed})
    before = db.von_storage_contract.find_one()
    with pytest.raises(shared.SharedStoreError):
        shared.verify(db, home)
    assert db.von_storage_contract.find_one() == before


def test_bound_home_and_reconnect(paired, monkeypatch):
    db, home, store = paired
    monkeypatch.delenv(shared.HOME_ENV, raising=False)
    with pytest.raises(shared.SharedStoreError):
        shared.admit(db)
    monkeypatch.setenv(shared.HOME_ENV, home)
    assert shared.admit(db) is db
    other = database(monkeypatch)
    with pytest.raises(shared.SharedStoreError):
        shared.admit(other)
    other.von_storage_contract.insert_one({**shared.CONTRACT, "home_id": home})
    (store.root_dir / shared.MARKER).unlink()
    with pytest.raises(shared.SharedStoreError):
        shared.admit(other)
    mark(store, home.encode())
    assert shared.admit(other) is other


def test_both_file_routes_must_match(paired, tmp_path, monkeypatch):
    db, home, primary = paired
    other = blob_store.LocalBlobStore(tmp_path / "different")
    mark(other, str(uuid4()).encode())
    routes = blob_store.FailoverBlobStore(
        primary=primary, secondary=other, primary_name="a", secondary_name="b"
    )
    monkeypatch.setattr(blob_store, "get_blob_store_from_env", lambda: routes)
    with pytest.raises(shared.SharedStoreError):
        shared.verify(db, home)
    mark(other, home.encode())
    shared.verify(db, home)


def test_no_standalone_mongo(paired, monkeypatch):
    db, home, _ = paired
    monkeypatch.setattr(db, "command", lambda name: {"isWritablePrimary": True})
    with pytest.raises(shared.SharedStoreError, match="transaction"):
        shared.verify(db, home)


def test_web_startup_rejects_unavailable_shared_db(monkeypatch):
    from src.backend.server.utils_flask import create_flask_app

    monkeypatch.setenv(shared.HOME_ENV, str(uuid4()))
    monkeypatch.setattr(mongo_client, "get_db", lambda: None)
    with pytest.raises(shared.SharedStoreError, match="unavailable"):
        create_flask_app(list, lambda *a: None)


def test_operator_marker_cannot_be_changed_by_normal_writers(paired, tmp_path):
    _, home, store = paired
    source = tmp_path / "source"
    source.write_bytes(b"changed")
    with pytest.raises(ValueError, match="operator-managed"):
        store.put_bytes("./" + shared.MARKER, b"changed")
    with pytest.raises(ValueError, match="operator-managed"):
        store.put_file(shared.MARKER, source)
    with pytest.raises(ValueError, match="operator-managed"):
        store.delete(shared.MARKER)
    assert store.get_bytes(shared.MARKER) == home.encode()


def test_old_sharded_cluster_refused(paired, monkeypatch):
    db, home, _ = paired
    monkeypatch.setattr(
        db,
        "command",
        lambda name: {
            "msg": "isdbgrid",
            "logicalSessionTimeoutMinutes": 30,
            "maxWireVersion": 7,
        },
    )
    with pytest.raises(shared.SharedStoreError, match="transaction"):
        shared.verify(db, home)
