"""Exercise download assembly with synthetic bytes. No daemon or live data."""

import hashlib
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import pack
from smoke import LibraryForm


def fixture(out):
    layer = out / "application.tar.gz"
    layer.write_bytes(b"fixture")
    pack.render(out, "x64", hashlib.sha256(layer.read_bytes()).hexdigest())


class Download(unittest.TestCase):
    def test_first_save_uses_the_rendered_library_token(self):
        form = '<input name="csrf" type="hidden" value="test-value">'
        reordered = '<input value="test-value" name="csrf" type="hidden">'
        self.assertEqual(LibraryForm.token(form), "test-value")
        self.assertEqual(LibraryForm.token(form + reordered), "test-value")
        with self.assertRaises(RuntimeError):
            LibraryForm.token("<form></form>")
        with self.assertRaises(RuntimeError):
            LibraryForm.token(form + reordered.replace("test-value", "different"))

    def test_bundle(self):
        with tempfile.TemporaryDirectory(prefix="Library & test ") as tmp:
            out = Path(tmp)
            fixture(out)
            source = (pack.ROOT / "compose.local.yaml").read_text()
            compose = (out / "compose.local.yaml").read_text()
            self.assertEqual(
                "".join(
                    line
                    for line in compose.splitlines(True)
                    if not line.startswith("    image:")
                ),
                source,
            )
            self.assertIn("127.0.0.1:", compose)
            self.assertIn("local-data:/state", compose)
            self.assertIn(pack.PROJECT + "-bundle:x64-", compose)
            recipe = (out / "Local.Dockerfile").read_text()
            self.assertNotIn("RUN ", recipe)
            self.assertIn("ADD application.tar.gz /", recipe)
            self.assertIn("COPY --from=database ", recipe)
            self.assertEqual(
                (out / "Local.Dockerfile.dockerignore").read_text(),
                "**\n!application.tar.gz\n",
            )
            if sys.platform == "win32":
                return
            binary = out / "docker"
            binary.write_text("""#!/bin/sh
echo "$@" >> calls
case "$1 $2" in
  'context inspect') echo "unix:///fake" ;;
  'info --format') case "$3" in *Architecture*) echo "$ARCH";; *) echo 'linux 28.0.0';; esac ;;
  'image inspect') exit "$ABSENT" ;;
esac
""")
            binary.chmod(0o700)

            def run(success, arch="x86_64", host="", absent="1"):
                log = out / "calls"
                log.write_text("")
                result = subprocess.run(
                    ["sh", str(out / "local")],
                    env={
                        "PATH": tmp + os.pathsep + "/usr/bin:/bin",
                        "ARCH": arch,
                        "DOCKER_HOST": host,
                        "ABSENT": absent,
                    },
                    capture_output=True,
                    check=False,
                    timeout=10,
                )
                self.assertEqual(result.returncode == 0, success, result.stderr)
                calls = log.read_text()
                self.assertEqual("scripts.local_home.owner" in calls, success)
                self.assertEqual(
                    "up -d --wait --no-build --pull never" in calls, success
                )
                if not success:
                    self.assertNotIn("compose -p", calls)
                return calls

            self.assertIn("build home", run(True))
            self.assertNotIn("build home", run(True, absent="0"))
            run(False, arch="aarch64")
            run(False, host="ssh://remote")
            (out / "application.tar.gz").write_bytes(b"damaged")
            run(False)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--windows-fixture"]:
        fixture(Path(sys.argv[2]))
    else:
        unittest.main()
