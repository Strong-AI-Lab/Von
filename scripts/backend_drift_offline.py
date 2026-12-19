"""Opt-in pytest plugin for the backend drift job's intentionally absent DB.

The CI contract is an unreachable MongoDB, not an empty working database.
Avoid waiting for the driver twice per lookup. Keep application fallback and
error handling, fake clients, and tests of other connection routes intact.
"""

import os
import time
from pathlib import Path

import pytest
from pymongo.errors import ServerSelectionTimeoutError

UNREACHABLE = "mongodb://127.0.0.1:1/ci"


def pytest_configure(config):
    if not (
        os.getenv("MONGO_URI") == os.getenv("MONGO_DNS_FALLBACK_URI") == UNREACHABLE
        and os.getenv("MONGO_ALLOW_LOCAL_FALLBACK") == "0"
    ):
        raise pytest.UsageError(
            "Backend drift isolation requires the offline CI endpoints"
        )
    from src.backend.db import mongo_client

    original = mongo_client._try_connect_uri
    driver = mongo_client.MongoClient
    blocked = 0

    def connect(uri, **kwargs):
        nonlocal blocked
        if uri == UNREACHABLE and mongo_client.MongoClient is driver:
            blocked += 1
            raise ServerSelectionTimeoutError("CI database intentionally unavailable")
        return original(uri, **kwargs)

    patch = pytest.MonkeyPatch()
    patch.setattr(mongo_client, "_try_connect_uri", connect)
    config.add_cleanup(patch.undo)
    config.add_cleanup(
        lambda: print(f"Offline Mongo selections: {blocked}", flush=True)
    )


_last_progress = 0.0


def pytest_runtest_logstart(nodeid, location):
    global _last_progress
    now = time.monotonic()
    if now - _last_progress >= 60:
        if path := os.getenv("BACKEND_DRIFT_PROGRESS"):
            Path(path).write_text(
                f"Last test started at checkpoint: {nodeid.split('[')[0]}\n"
            )

        _last_progress = now
