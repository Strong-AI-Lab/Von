"""Create one native library download from a clean checkout and a BuildKit export."""

import argparse
import hashlib
import shutil
import subprocess
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PRODUCT = "Von"
PROJECT = PRODUCT.lower() + "-local"
ARCHES = {"x64": "x86_64|amd64", "arm64": "aarch64|arm64"}


def replace(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f"Review the changed installer contract: {before}")
    return text.replace(before, after)


def render(out, arch, digest):
    """Use the same pinned runtime, final stage and Compose service as the Git path."""
    image = f"{PROJECT}-bundle:{arch}-{digest}"
    source = (ROOT / "Local.Dockerfile").read_text()
    base, build = source.split("RUN --mount=", 1)
    _, finish = build.split("FROM application AS home\n")
    if " AS application\n" not in base or "ENTRYPOINT " not in finish:
        raise ValueError("Unexpected build stages")
    (out / "Local.Dockerfile").write_text(
        base + "ADD application.tar.gz /\nFROM application AS home\n" + finish
    )
    (out / "Local.Dockerfile.dockerignore").write_text("**\n!application.tar.gz\n")
    compose = (ROOT / "compose.local.yaml").read_text()
    (out / "compose.local.yaml").write_text(
        replace(compose, "    build:", f"    image: {image}\n    build:")
    )
    shutil.copyfile(ROOT / "local.empty.env", out / "local.empty.env")
    cmd = (ROOT / "local.cmd").read_text()
    cmd = replace(cmd, 'set "cpu="', f'set "cpu=^({ARCHES[arch]})$"')
    cmd = replace(cmd, 'set "image="', f'set "image={image}"')
    cmd = replace(
        cmd,
        ":build\ncall",
        """:build
"%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" -NoProfile -Command "if ((Get-FileHash -LiteralPath application.tar.gz -Algorithm SHA256 -ErrorAction Stop).Hash -ne '@digest@') {exit 1}" || goto damaged
call""".replace("@digest@", digest),
    )
    (out / f"Start {PRODUCT}.cmd").write_bytes(cmd.replace("\n", "\r\n").encode())
    script = (ROOT / "local").read_text()
    script = replace(
        script,
        "First build downloads several GB.",
        "First start needs internet for the pinned base images.",
    )
    script = replace(
        script,
        '    if [ "${1:-start}" = rebuild ]; then compose build home; fi',
        f"""    case "$(docker info --format '{{{{.Architecture}}}}')" in
        {ARCHES[arch]}) ;;
        *) echo "This download needs a {arch} Linux engine." >&2; exit 1 ;;
    esac
    if [ "${{1:-start}}" = rebuild ] || ! docker image inspect {image} >/dev/null 2>&1; then
        if command -v sha256sum >/dev/null; then
            actual=$(sha256sum application.tar.gz)
        else
            actual=$(shasum -a 256 application.tar.gz)
        fi
        [ "${{actual%% *}}" = {digest} ] || {{ echo "Damaged download. Extract the ZIP again." >&2; exit 1; }}
        compose build home
    fi""",
    )
    script = replace(
        script, "up -d --wait home", "up -d --wait --no-build --pull never home"
    )
    (out / "local").write_text(script)
    (out / "local").chmod(0o755)


def package(out, arch, layer):
    with tarfile.open(layer, "r|gz") as archive:
        names = set()
        for item in archive:
            name = item.name.removeprefix("./").rstrip("/")
            if name in ("", "."):
                continue
            parts = Path(name).parts
            if (
                parts[0] != "app"
                or ".." in parts
                or any(p.startswith(".env") for p in parts)
            ):
                raise ValueError("Unexpected application content")
            names.add(name)
    if (
        not {"app/.venv/bin/python", "app/scripts/local_home/launch.py", "app/pdm.lock"}
        <= names
    ):
        raise ValueError("Incomplete application layer")
    with layer.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    folder = out / f"{PRODUCT}-{arch}"
    folder.mkdir(parents=True)
    render(folder, arch, digest)
    shutil.copyfile(ROOT / "packaging/library/START.md", folder / "START.txt")
    shutil.copyfile(ROOT / "LICENSE", folder / "LICENSE")
    revision = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True
    ).strip()
    (folder / "VERSION.txt").write_text(
        f"{PRODUCT} {arch}\nGit {revision}\nSHA256 {digest}  application.tar.gz\n"
    )
    target = folder.with_suffix(".zip")
    with zipfile.ZipFile(target, "x") as z:
        for path in sorted(folder.iterdir()):
            z.write(path, path.name)
        z.write(layer, "application.tar.gz")
    if target.stat().st_size >= 2**31:
        raise ValueError("Release asset exceeds the per-file limit")
    print(target.name, target.stat().st_size, "bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("arch", choices=ARCHES)
    parser.add_argument("layer", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()
    package(options.output, options.arch, options.layer)
