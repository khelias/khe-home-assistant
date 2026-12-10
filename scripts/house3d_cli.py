"""The 3D engine's command line (@khelias/house3d, installed by `npm ci`), which these scripts call
for everything about the model format: validate, the card's model and its hash, the privacy scan.

It needs Node 26 or later: HOUSE3D_NODE, else the `node` on PATH (the desktop app's PATH has an
old one).
"""

import functools
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = ROOT / "node_modules" / "@khelias" / "house3d"
CLI = PACKAGE / "dist" / "cli.js"
# the engine's made-up houses
FIXTURES = PACKAGE / "dist" / "fixtures"
NODE_MAJOR = 26


@functools.cache
def node():
    """A Node new enough for the engine, or exit saying what to do."""
    exe = os.environ.get("HOUSE3D_NODE") or shutil.which("node")
    if not exe:
        raise SystemExit(f"house3d: no node on PATH; install Node {NODE_MAJOR} or set HOUSE3D_NODE")
    try:
        r = subprocess.run([exe, "--version"], check=False, capture_output=True, text=True)
        version = r.stdout.strip()
    except OSError as e:
        raise SystemExit(f"house3d: {exe} does not run ({e}); set HOUSE3D_NODE") from e
    major = re.match(r"v(\d+)\.", version)
    if not major or int(major.group(1)) < NODE_MAJOR:
        raise SystemExit(
            f"house3d: {exe} is Node {version or 'unknown'}, the engine needs {NODE_MAJOR} or "
            "later; set HOUSE3D_NODE"
        )
    return exe


def run(*args, **kwargs):
    """`house3d <args>`, as subprocess.run gives it."""
    exe = node()
    if not CLI.is_file():
        raise SystemExit("house3d: the engine package is not installed: run `npm ci`")
    kwargs.setdefault("check", False)
    return subprocess.run([exe, str(CLI), *map(str, args)], encoding="utf-8", **kwargs)  # noqa: PLW1510


def output(*args):
    """What `house3d <args>` prints; exit with its message when it fails."""
    r = run(*args, capture_output=True)
    if r.returncode:
        raise SystemExit((r.stderr or r.stdout).strip() or f"house3d {args[0]} failed")
    return r.stdout


def problems(path):
    """The model file's problems as lines, [] for none."""
    r = run("validate", path, capture_output=True)
    if r.returncode not in (0, 1) or not r.stdout.strip():
        raise SystemExit((r.stderr or "house3d validate failed").strip())
    return [
        f"{p['path']}: {p['message']}" if p.get("path") else p["message"]
        for p in json.loads(r.stdout)
    ]


def card_model(path):
    """The model the HA card gets: every layer but showcase, with the family's room names."""
    return json.loads(output("model", "--card", path))


def card_model_hash(path):
    """The sha-256 of card_model()'s canonical JSON, which a set of stills records."""
    return output("model", "--card", "--hash", path).strip()
