"""Run a single private home inside the local container. Never adopt an existing database."""

import fcntl
import json
import os
import re
import secrets
import signal
import subprocess
import sys
import time
import uuid
from contextlib import ExitStack
from pathlib import Path

from pymongo import MongoClient
from pymongo.errors import AutoReconnect, OperationFailure, ServerSelectionTimeoutError

from src.backend.db.shared_store import CONTRACT, MARKER

from .credentials import PRODUCT, provision

STATE = Path("/state")
RUN = Path("/run/local-home")
DB = "local_home"
WEB_UID = 10002
MONGO_UID = 10001
TARGET = "127.0.0.1:27017"


def atomic(path, body):
    tmp = path.with_suffix(".staging")
    with tmp.open("w") as f:
        f.write(body)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)
    directory = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)


def identity(root):
    path = root / "home.json"
    if not path.exists():
        if any(p.name != "home.staging" for p in root.iterdir()):
            raise RuntimeError("Unknown volume")
        atomic(
            path,
            json.dumps(
                {
                    "product": PRODUCT,
                    "version": 1,
                    "home": str(uuid.uuid4()),
                    "key": secrets.token_hex(48),
                }
            ),
        )
    state = json.loads(path.read_text())
    if (
        state.get("product") != PRODUCT
        or type(state.get("version")) is not int
        or state["version"] != 1
        or set(state) != {"home", "version", "key", "product"}
        or not re.fullmatch("[0-9a-f]{96}", state.get("key", ""))
        or str(uuid.UUID(state["home"])) != state["home"]
    ):
        raise RuntimeError("Wrong local home")
    return state


def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=30)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


def database(spawn, state):
    home = state["home"]
    replica = "local_" + home.replace("-", "")
    ready = STATE / "ready"
    files = STATE / "files"
    marker = files / MARKER
    data = STATE / "database"
    key = RUN / "replica.key"
    if not ready.exists() and (STATE / "owner.hash").exists():
        raise RuntimeError("Missing local storage marker")
    if ready.exists():
        if (
            ready.read_text() != home
            or marker.read_text() != home
            or not (data / "WiredTiger").is_file()
        ):
            raise RuntimeError("Incomplete local storage")
    else:
        data.mkdir(exist_ok=True)
        os.chown(data, MONGO_UID, MONGO_UID)
        files.mkdir(exist_ok=True)
        marker.parent.mkdir(exist_ok=True)
        if marker.exists() and marker.read_text() != home:
            raise RuntimeError("Foreign file store")
        atomic(marker, home)
        for p in (files, marker.parent, marker):
            os.chown(p, WEB_UID, WEB_UID)
    atomic(key, state["key"])
    os.chown(key, MONGO_UID, MONGO_UID)
    proc = spawn(
        [
            "mongod",
            "--bind_ip",
            "127.0.0.1",
            "--nounixsocket",
            "--dbpath",
            str(data),
            "--replSet",
            replica,
            "--auth",
            "--keyFile",
            str(key),
            "--wiredTigerCacheSizeGB",
            "0.25",
            "--setParameter",
            "diagnosticDataCollectionEnabled=false",
        ],
        MONGO_UID,
    )
    with MongoClient(
        TARGET, directConnection=True, serverSelectionTimeoutMS=1000
    ) as bootstrap:
        for _ in range(90):
            if proc.poll() is not None:
                raise RuntimeError("Database exited")
            try:
                hello = bootstrap.admin.command("hello")
                if hello.get("setName") == replica and hello.get("isWritablePrimary"):
                    break
                if not ready.exists() and not hello.get("setName"):
                    try:
                        bootstrap.admin.command(
                            "replSetInitiate",
                            {"_id": replica, "members": [{"_id": 0, "host": TARGET}]},
                        )
                    except OperationFailure as exc:
                        if exc.code not in (13, 23):
                            raise
            except (AutoReconnect, ServerSelectionTimeoutError):
                pass
            time.sleep(0.5)
        else:
            raise RuntimeError("Local election timed out")
        if not ready.exists():
            # MongoDB's localhost exception can only grant roles on admin.
            # Keep this maintenance account out of the application credentials.
            account = STATE / "maintenance"
            if not account.exists():
                atomic(account, secrets.token_hex(32))
            password = account.read_text()
            try:
                bootstrap.admin.command(
                    "createUser",
                    "local_maintenance",
                    pwd=password,
                    roles=["userAdminAnyDatabase"],
                )
            except OperationFailure as exc:
                if exc.code not in (13, 51003):
                    raise
    # Only the bootstrap authority persists. Rotate the application password
    # on every start, even when recovering from an interrupted first start.
    app_password = secrets.token_hex(32)
    with MongoClient(
        TARGET,
        username="local_maintenance",
        password=(STATE / "maintenance").read_text(),
        authSource="admin",
        directConnection=True,
        serverSelectionTimeoutMS=5000,
    ) as manager:
        users = manager.admin.command("usersInfo", "local_app")["users"]
        roles = [{"role": "readWrite", "db": DB}]
        if (not users and ready.exists()) or (users and users[0]["roles"] != roles):
            raise RuntimeError("Unexpected application roles")
        manager.admin.command(
            "updateUser" if users else "createUser",
            "local_app",
            pwd=app_password,
            roles=roles,
        )
    uri = f"mongodb://local_app:{app_password}@{TARGET}/{DB}?authSource=admin&replicaSet={replica}&serverSelectionTimeoutMS=10000"
    with MongoClient(uri) as client:
        db = client[DB]
        db.command("ping")
        expected = {**CONTRACT, "home_id": home}
        if not ready.exists():
            db.von_storage_contract.update_one(
                {"_id": "shared"}, {"$setOnInsert": expected}, upsert=True
            )
        if db.von_storage_contract.find_one({"_id": "shared"}) != expected:
            raise RuntimeError("Wrong database contract")
        if not ready.exists():
            atomic(ready, home)
    return uri


def main():
    os.umask(0o077)
    mounts = {
        row.split()[4]: row.split(" - ")[1].split()[0]
        for row in Path("/proc/self/mountinfo").read_text().splitlines()
    }
    if os.getuid() != 0 or str(STATE) not in mounts or mounts.get(str(RUN)) != "tmpfs":
        raise RuntimeError("Expected a dedicated local volume")
    lock = os.open(STATE, os.O_RDONLY | os.O_DIRECTORY)
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    state = identity(STATE)
    os.chmod(STATE, 0o711)
    os.chmod(RUN, 0o711)
    web = RUN / "web"
    web.mkdir()
    children = []

    def shutdown(*_):
        raise SystemExit(0)

    signal.signal(signal.SIGTERM, shutdown)
    signal.signal(signal.SIGINT, shutdown)
    with ExitStack() as stack:

        def spawn(cmd, uid, env=None):
            proc = subprocess.Popen(
                cmd,
                user=uid,
                group=uid,
                extra_groups=[],
                env=env or {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": "/tmp"},
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            stack.callback(stop, proc)
            children.append(proc)
            return proc

        print("Checking private storage…", flush=True)
        uri = database(spawn, state)
        print("Preparing local credentials…", flush=True)
        auth = provision(spawn, RUN, web, uri)
        for file in [*web.iterdir(), web]:
            os.chown(file, 0, WEB_UID)
            os.chmod(file, 0o750 if file == web else 0o440)
        env = {
            "PATH": "/app/.venv/bin:/usr/local/bin:/usr/bin:/bin",
            "HOME": "/tmp",
            "VON_DB_NAME": DB,
            "VON_SHARED_HOME_ID": state["home"],
            "VON_BLOB_STORE_BACKEND": "local",
            "VON_BLOB_STORE_LOCAL_ROOT": str(STATE / "files"),
            "MONGO_ALLOW_LOCAL_FALLBACK": "0",
            "VON_USE_MOCK_DB": "0",
            "VON_DURABLE_WORKFLOWS_ENABLE": "0",
            "VON_INTERNAL_MCP_ENABLE": "0",
            "VON_EVENT_WORKFLOW_INTEGRATION_ENABLE": "0",
            "VON_CHAT_PROMPT_DISPATCHER_ENABLE": "0",
            "VON_PREWARM_DISABLE": "1",
            "VON_RAG_STARTUP_REQUEUE": "0",
            "VON_WORKFLOW_DISCOVERY_BACKEND": "lexical",
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHON_DOTENV_DISABLED": "1",
            **auth,
        }
        print("Starting the local web application…", flush=True)
        spawn([sys.executable, "-m", "scripts.local_home.web"], WEB_UID, env)
        while all(p.poll() is None for p in children):
            time.sleep(1)
        for proc in children:
            if proc.poll() is not None:
                print(
                    "Stopped component",
                    Path(proc.args[0]).name,
                    proc.returncode,
                    flush=True,
                )
        raise RuntimeError("A local component exited")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 - redact all child and database errors
        reason = (
            str(error)
            if type(error) is RuntimeError
            and str(error)
            in {
                "Unknown volume",
                "Wrong local home",
                "Wrong database contract",
                "Expected a dedicated local volume",
                "Missing local storage marker",
                "Incomplete local storage",
                "Foreign file store",
                "Database exited",
                "Local election timed out",
                "A local component exited",
            }
            else type(error).__name__
        )
        print(
            "Local startup stopped.",
            reason,
            "Your volume has been retained.",
            file=sys.stderr,
        )
        sys.exit(1)
