"""Only the local container operator can claim a new home."""

import fcntl
import getpass
import os
import sys
from pathlib import Path

from werkzeug.security import generate_password_hash

OWNER = Path("/state/owner.hash")


def claim(password, path=OWNER):
    if not 12 <= len(password) <= 256:
        raise ValueError("Use 12 to 256 characters.")
    if path.exists():
        raise FileExistsError("Already claimed")
    staging = path.with_suffix(".new")
    with staging.open("w") as f:
        f.write(generate_password_hash(password))
        f.flush()
        os.fsync(f.fileno())
    os.chmod(staging, 0o440)
    if path == OWNER:
        os.chown(staging, 0, 10002)
    os.link(staging, path)
    staging.unlink()


def main():
    os.umask(0o077)
    with OWNER.with_suffix(".lock").open("a") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        if OWNER.exists():
            return
        if not Path("/state/ready").is_file():
            sys.exit("Wait for storage to become ready first.")
        print(
            "Choose a local passphrase of at least 12 characters. Save it in a password manager.",
            flush=True,
        )
        if sys.stdin.isatty():
            password = getpass.getpass("New passphrase: ")
            if password != getpass.getpass("Repeat passphrase: "):
                sys.exit("The passphrases differ. Run the command again.")
        else:
            password = sys.stdin.readline().rstrip("\n")
        try:
            claim(password)
        except ValueError as error:
            sys.exit(str(error))


if __name__ == "__main__":
    main()
