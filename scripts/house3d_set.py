"""The files of a baked house (khe-house3d scripts/house3d-bake-light.sh) and their hash, for what puts one
into Home Assistant (house3d-media.py) and into the demo (house3d-build.py). Needs python3 alone."""

import hashlib
import json
import sys
from pathlib import Path


def set_files(folder):
    """The set's files, geo.json first, or an exit when the folder is not a whole set."""
    folder = Path(folder)
    head = folder / "geo.json"
    if not head.is_file():
        sys.exit(f"house3d: no geo.json in {folder}")
    geo = json.loads(head.read_text())
    lit = [name for name, part in geo["parts"].items() if part["baked"]]
    names = [f"{part}-{state}.ktx2" for part in lit for state in geo["states"]]
    names += [f"house-{state}-open.ktx2" for state in geo["states"]]
    files = [head, folder / "geo.bin", *(folder / name for name in sorted(names))]
    missing = [f.name for f in files if not f.is_file()]
    if missing:
        sys.exit(f"house3d: {folder} is not a whole set, without {', '.join(missing)}")
    return files


def set_hash(files):
    """The same files give the same hash."""
    h = hashlib.sha256()
    for f in files:
        h.update(f.name.encode() + b"\0" + hashlib.sha256(f.read_bytes()).digest())
    return h.hexdigest()
