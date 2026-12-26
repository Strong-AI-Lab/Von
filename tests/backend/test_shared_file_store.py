"""Shared file reads use registered bytes and retain the existing audience."""

import hashlib
from pathlib import Path

import pytest

from src.backend.services import blob_store
from src.backend.services import computer_file_copy_service as files


@pytest.mark.parametrize("attributes", [True, False])
def test_check_identity_before_content_and_verify_bytes(
    tmp_path, monkeypatch, attributes
):
    store = blob_store.LocalBlobStore(tmp_path)
    key = "papers/record.pdf"
    expected = b"synthetic document"
    digest = hashlib.sha256(expected).hexdigest()
    metadata = {"sha256": digest, "size_bytes": len(expected), "blob_key": key}
    if attributes:
        metadata["file_copy_metadata_storage"] = "attributes.v1"
    doc = {
        "attributes": metadata,
        "relationships": {"#V#specific_to_user": ["#V#owner"]},
    }
    monkeypatch.setattr(files, "_load_file_copy_concept_doc", lambda **kw: doc)
    values = {
        "#V#has_blob_key": key,
        "#V#has_sha256": digest,
        "#V#has_size_bytes": str(len(expected)),
    }
    monkeypatch.setattr(files, "_first_text_value", lambda _, name: values.get(name))
    monkeypatch.setattr(blob_store, "get_blob_store_from_env", lambda: store)

    def fetch(actor):
        return files.fetch_file_copy_bytes(
            file_copy_concept_id="#V#copy", user_concept_id=actor
        )

    store.put_bytes(key, expected)
    assert fetch("#V#owner")["data"] == expected
    for wrong in (b"x" * len(expected), expected[:-1]):
        store.put_bytes(key, wrong)
        assert fetch("#V#peer") == {"success": False, "error": "not_found"}
        assert fetch("#V#owner") == {"success": False, "error": "blob_integrity_failed"}


def test_failed_local_copy_never_publishes_a_prefix(tmp_path, monkeypatch):
    store = blob_store.LocalBlobStore(tmp_path / "shared")
    key = "papers/working.txt"
    store.put_bytes(key, b"original")
    source = tmp_path / "new.txt"
    source.write_bytes(b"replacement")

    def interrupted(*args, **kwargs):
        target = args[1]
        if hasattr(target, "write"):
            target.write(b"partial")
            target.flush()
        else:
            Path(target).write_bytes(b"partial")
        assert store.get_bytes(key) == b"original"
        assert store.list() == [key]
        raise OSError("interrupted copy")

    monkeypatch.setattr(blob_store.shutil, "copyfileobj", interrupted)
    monkeypatch.setattr(blob_store.shutil, "copyfile", interrupted)
    with pytest.raises(OSError, match="interrupted copy"):
        store.put_file(key, source)
    assert store.get_bytes(key) == b"original"
    assert list((tmp_path / "shared" / "papers").iterdir()) == [
        tmp_path / "shared" / key
    ]


def test_shared_home_requires_verifiable_file_metadata(tmp_path, monkeypatch):
    store = blob_store.LocalBlobStore(tmp_path)
    store.put_bytes("paper", b"abc")
    attrs = {"blob_key": "paper", "file_copy_metadata_storage": "attributes.v1"}
    monkeypatch.setattr(
        files, "_load_file_copy_concept_doc", lambda **kw: {"attributes": attrs}
    )
    monkeypatch.setattr(blob_store, "get_blob_store_from_env", lambda: store)
    monkeypatch.delenv("VON_SHARED_HOME_ID", raising=False)
    assert (
        files.fetch_file_copy_bytes(file_copy_concept_id="#V#paper")["data"] == b"abc"
    )
    monkeypatch.setenv("VON_SHARED_HOME_ID", "synthetic")
    assert (
        files.fetch_file_copy_bytes(file_copy_concept_id="#V#paper")["error"]
        == "blob_integrity_failed"
    )
    attrs["file_copy_metadata_storage"] = "future"
    assert (
        files.fetch_file_copy_bytes(file_copy_concept_id="#V#paper")["error"]
        == "unsupported_file_format"
    )
