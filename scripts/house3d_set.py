"""The files of a baked house (khe-house3d scripts/house3d-bake-light.sh) and their hash, for what puts one
into Home Assistant (house3d-media.py) and into the demo (house3d-build.py). Needs python3 alone."""

import hashlib
import json
import sys
from pathlib import Path

SEASONS = ("winter", "bare", "spring", "summer", "autumn")
LAYERS = ("future", "surroundings")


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


def made_for(files):
    """The look (card/src/season.ts) and the card model's hash the set was made for: its season, winter
    in one without, and the layers it holds, as in summer+future+surroundings."""
    geo = json.loads(files[0].read_text(encoding="utf-8"))
    season, holds = geo.get("season", "winter"), geo.get("holds", [])
    if season not in SEASONS:
        sys.exit(f"house3d: no season {season}")
    if not set(holds) <= set(LAYERS):
        sys.exit(f"house3d: a set holds only {' and '.join(LAYERS)}, not {', '.join(holds)}")
    return "+".join([season, *(x for x in LAYERS if x in holds)]), geo["model"]


def by_look(sets):
    """The cards' `baked` (card/src/baked.ts) from a set's entry per look: winter's own keys, the other
    seasons' under `seasons`, those with a layer under `with`."""
    others = {s: sets[s] for s in SEASONS if s in sets and s != "winter"}
    layered = {look: sets[look] for look in sorted(sets) if "+" in look}
    return {
        **sets.get("winter", {}),
        **({"seasons": others} if others else {}),
        **({"with": layered} if layered else {}),
    }


def looks_of(baked):
    """by_look() the other way."""
    sets = {**baked.get("seasons", {}), **baked.get("with", {})}
    winter = {k: v for k, v in baked.items() if k not in ("seasons", "with")}
    return {"winter": winter, **sets} if winter else sets


def set_hash(files):
    """The same files give the same hash."""
    h = hashlib.sha256()
    for f in files:
        h.update(f.name.encode() + b"\0" + hashlib.sha256(f.read_bytes()).digest())
    return h.hexdigest()
