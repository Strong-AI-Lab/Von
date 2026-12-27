"""Disposable hosted runner only. Prove that both entry points reopen one library."""

import http.cookiejar
import os
import re
import secrets
import select
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

import pack


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


class LibraryForm(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tokens = set()

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "input" and fields.get("name") == "csrf" and fields.get("value"):
            self.tokens.add(fields["value"])

    @classmethod
    def token(cls, html):
        parser = cls()
        parser.feed(html)
        parser.close()
        require(len(parser.tokens) == 1, "No unambiguous library form token")
        return parser.tokens.pop()


def start(folder, secret, first):
    import pty
    import termios

    pending = [b"New passphrase: ", b"Repeat passphrase: "] if first else []
    pid, fd = pty.fork()
    if pid == 0:
        os.chdir(folder)
        os.execl("/bin/sh", "sh", "./local")
    end = time.monotonic() + 600
    output = b""
    try:
        while time.monotonic() < end:
            if not select.select([fd], [], [], 2)[0]:
                continue
            try:
                chunk = os.read(fd, 16384)
            except OSError:
                break
            if not chunk:
                break
            output += chunk
            if pending and pending[0] in output:
                require(not termios.tcgetattr(fd)[3] & termios.ECHO, "Terminal echo on")
                pending.pop(0)
                os.write(fd, secret + b"\n")
        else:
            raise TimeoutError("Launcher did not finish")
    finally:
        os.close(fd)
    require(secret not in output, "Passphrase appeared on terminal")
    if os.waitpid(pid, 0)[1] or pending or b"Open http://127.0.0.1:" not in output:
        raise RuntimeError(output[-1300:].decode(errors="replace"))


def check(base, secret, create):
    client = urllib.request.build_opener(
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())
    )

    def page(route, data=None):
        request = urllib.request.Request(
            base + route,
            headers={"Origin": base},
            data=urllib.parse.urlencode(data).encode() if data else None,
        )
        with client.open(request, timeout=45) as result:
            return result.url, result.read().decode()

    require(page("/von/papers")[0] == base + "/local/login", "Anonymous access")
    url, html = page("/local/login", {"password": secret.decode()})
    require(url == base + "/von/papers", "Owner login failed")
    doi = "10.1234/synthetic-install-42"
    if create:
        require(doi not in html, "Unexpected previous library")
        token = LibraryForm.token(html)
        page(
            "/von/papers",
            {"csrf": token, "action": "save", "kind": "identifier", "reference": doi},
        )
        html = page("/von/papers")[1]
    require(doi in html, "Missing saved DOI")


def main():
    require(
        os.environ.get("GITHUB_ACTIONS") == "true"
        and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted",
        "Use a fresh hosted runner",
    )
    volume = pack.PROJECT + "_local-data"
    require(
        volume
        not in subprocess.check_output(
            ["docker", "volume", "ls", "-q"], text=True
        ).splitlines(),
        "Refusing existing volume",
    )
    bundle = Path(sys.argv[1]).resolve()
    port = re.search(
        r"127\.0\.0\.1:([0-9]+):", (pack.ROOT / "compose.local.yaml").read_text()
    )[1]
    base = "http://127.0.0.1:" + port
    secret = secrets.token_urlsafe(24).encode()
    for phase, folder in enumerate([bundle, bundle, pack.ROOT, bundle]):
        start(folder, secret, phase == 0)
        check(base, secret, phase == 0)
        subprocess.run(["sh", "./local", "stop"], cwd=folder, check=True)
        print(
            "PASS",
            [
                "first claim and DOI",
                "cached restart",
                "same owner via Git",
                "return to download",
            ][phase],
            flush=True,
        )


if __name__ == "__main__":
    main()
