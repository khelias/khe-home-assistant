#!/usr/bin/env python3
"""Build the HA dashboard demo of the made-up demo house; the standalone viewer build and the
privacy scan are the engine's (`house3d`, @khelias/house3d, through house3d_cli.py).

Usage:  house3d-build.py --demo OUTDIR                  build the HA dashboard demo of the demo house
        house3d-build.py MODEL OUTDIR                   house3d viewer: build the viewer, then scan
        house3d-build.py --scan [--count] [ALLOW]... MODEL PATH...
                                                        house3d scan, exit 1 on any hit

The demo build reads only committed files, so it needs python3 alone (demo.yml runs it in a bare
checkout): the card and the engine as `npm run build` wrote them into house3d/ (their version is
house3d/build.json's), demo/model.json, the made-up demo house's card model written by the same
build, never a model argument or HOUSE3D_MODEL, and writes every .html, .js, .css and .svg of
demo/, its cameras' pictures (demo/stills/), its house in baked light (demo/baked/<season>/), the dashboard cards (cards/khe-cards.js), model.json with every layer the card gets in HA,
and the dashboard: the house's own on made-up data (scripts/dashboard_demo.py) as
dashboard.json, their starting states as states.json, their chart data as series.json and the
scenarios a visitor plays (scripts/dashboard_scenarios.py) as scenarios.json, the simulated
recorder it reads its history and dated states from as recorder.json (one file for both
languages), and the same in English with the demo house's model as dashboard.en.json,
states.en.json, series.en.json, scenarios.en.json and model.en.json. In the demo's files
__HOUSE3D_VERSION__ becomes the card's version, __KHE_CARDS_VERSION__ the dashboard cards'
version and __DEMO_VERSION__ a hash of the demo's files, the generated JSON files and those two
versions. demo.yml publishes it at khe.ee/ha/demo/, in a window on khe-sites' khe.ee/ha/. The demo house is
public; the dashboard comes from the generator, which names the real house's devices, so
check.sh scans the demo build with the real model whenever one is at hand.
"""

import gzip
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dashboard_demo
import dashboard_scenarios
import house3d_cli
from house3d_set import SEASONS, by_look, made_for, set_files, set_hash

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "house3d"
DEMO = ROOT / "demo"
CARDS = ROOT / "cards" / "khe-cards.js"
CARDS_PARTS = ROOT / "cards" / "parts"
BUILD = SRC / "build.json"
DEMO_MODEL = DEMO / "model.json"
ENGINE = "house3d.js"
DEMO_SUFFIXES = (".html", ".js", ".css", ".svg")
STILLS = "stills"
BAKED = "baked"


def version_of(path, name):
    """The integer a JS module declares as `[export] const <name> = N;`."""
    m = re.search(rf"^(?:export )?const {name} = (\d+);", path.read_text(), re.MULTILINE)
    if not m:
        sys.exit(f"{path.name}: no {name}")
    return m.group(1)


def card_version():
    return json.loads(BUILD.read_text(encoding="utf-8"))["version"]


def cards_version():
    return version_of(CARDS, "KHE_CARDS_VERSION")


def demo_files(demo=DEMO):
    """The demo's own files, flat and sorted; nothing else (a .DS_Store) goes out."""
    return sorted(f for f in Path(demo).iterdir() if f.is_file() and f.suffix in DEMO_SUFFIXES)


def demo_stills(demo=DEMO):
    """The demo cameras' pictures, sorted (scripts/demo-stills.mjs draws them)."""
    return sorted((Path(demo) / STILLS).glob("*.webp"))


def demo_baked(demo=DEMO):
    """The demo house's baked sets, season -> its files (khe-house3d scripts/house3d-bake-light.sh made
    them); in a season without one the page shows Foto."""
    lit = Path(demo) / BAKED
    return {s: set_files(lit / s) for s in SEASONS if (lit / s).is_dir()}


def baked_dir(files):
    """Where a set lies in the build: its hash is a folder, not a query, so an address asked for
    before or after its build is live is a miss and never another set's file, kept for a year."""
    return f"{BAKED}/{set_hash(files)[:10]}"


def model_hash(model):
    """The engine's hash of a card model (`house3d hash`), worked out here: this build has no Node."""
    text = json.dumps(model, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode()).hexdigest()


def baked_config(model, demo=DEMO):
    """The 3D cards' `baked`: where each season's set lies beside the page (baked_dir) and the model it
    was made from. A set of another model or season stops the build: the page would show Foto, or snow
    in July."""
    sets, of = {}, model_hash(model)
    for season, files in demo_baked(demo).items():
        if made_for(files) != (season, of):
            sys.exit(
                f"demo/baked/{season} is of another demo/model.json or season: "
                "bake it again (docs/operational-notes.md)"
            )
        sets[season] = {"url": f"./{baked_dir(files)}/{{file}}", "model": of}
    return by_look(sets)


def demo_model():
    return json.loads(DEMO_MODEL.read_text(encoding="utf-8"))


def demo_data(model):
    """The demo dashboard's generated files, name -> text: the config, states, series and
    scenarios, and the same in English with the demo house's model (ADR-003)."""
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    baked = baked_config(model)
    return {
        "model.json": dump(model),
        "dashboard.json": dump(dashboard_demo.demo_config(model, baked)),
        "states.json": dump(dashboard_demo.demo_states(model)),
        "series.json": dump(dashboard_demo.demo_series()),
        "dashboard.en.json": dump(dashboard_demo.demo_config_en(model, baked)),
        "states.en.json": dump(dashboard_demo.demo_states_en(model)),
        "series.en.json": dump(dashboard_demo.demo_series_en()),
        "model.en.json": dump(dashboard_demo.demo_model_en(model)),
        "scenarios.json": dump(dashboard_scenarios.demo_scenarios(model)),
        "recorder.json": dump(dashboard_demo.demo_recorder()),
        "scenarios.en.json": dump(dashboard_scenarios.demo_scenarios_en(model)),
    }


def demo_version(card, demo=DEMO, data=None):
    """First 10 hex of a SHA-256 over the demo's files, its generated JSON and the card version
    they import: a generator change moves the version as a demo file change does."""
    if data is None:
        data = demo_data(demo_model())
    h = hashlib.sha256(card.encode())
    for f in [*demo_files(demo), *demo_stills(demo)]:
        h.update(b"\0" + f.name.encode() + b"\0" + f.read_bytes())
    for name in sorted(data):
        h.update(b"\0" + name.encode() + b"\0" + data[name].encode())
    return h.hexdigest()[:10]


def build_demo(outdir):
    model = demo_model()
    data = demo_data(model)
    out = Path(outdir)
    shutil.copytree(
        SRC, out, dirs_exist_ok=True, ignore=shutil.ignore_patterns("build.json", ".DS_Store")
    )
    shutil.copyfile(CARDS, out / CARDS.name)
    shutil.copytree(CARDS_PARTS, out / CARDS_PARTS.name, dirs_exist_ok=True)
    # nginx and Cloudflare cache .js for 30 days: ?v= on every module, as on HA's resource URL.
    # The card and engine keep the build's version, and the dashboard cards theirs, so HA's
    # resource URLs move only with them.
    version, cards = card_version(), cards_version()
    demo = demo_version(f"{version}/{cards}", data=data)
    for f in demo_files():
        text = f.read_text(encoding="utf-8")
        text = text.replace("__HOUSE3D_VERSION__", version).replace("__DEMO_VERSION__", demo)
        text = text.replace("__KHE_CARDS_VERSION__", cards)
        (out / f.name).write_text(text, encoding="utf-8")
    (out / STILLS).mkdir(exist_ok=True)
    for f in demo_stills():
        shutil.copyfile(f, out / STILLS / f.name)
    for files in demo_baked().values():
        lit = out / baked_dir(files)
        lit.mkdir(parents=True, exist_ok=True)
        for f in files:
            shutil.copyfile(f, lit / f.name)
        # the geometry goes out packed: khe-homelab's nginx sends the .gz beside a file, and Cloudflare packs no .bin
        (lit / "geo.bin.gz").write_bytes(gzip.compress((lit / "geo.bin").read_bytes(), 9, mtime=0))
    for name, text in data.items():
        (out / name).write_text(text, encoding="utf-8")
    print(f"built demo {out} (card {version}, cards v{cards}, demo {demo})")
    return 0


def engine_allowed(args):
    """`house3d scan`'s arguments, with the engine module's `devices` label allowed: its schema
    validator names the key without carrying one. Allowed in that file alone."""
    # the CLI takes --count only first
    n = 1 if args[:1] == ["--count"] else 0
    allow = []
    for p in map(Path, args[n:]):
        module = p if p.name == ENGINE else p / ENGINE
        if module.is_file():
            allow += ["--allow-devices-key", str(module)]
    return [*args[:n], *allow, *args[n:]]


def main(argv):
    if len(argv) == 2 and argv[0] == "--demo":
        return build_demo(argv[1])
    if argv[:1] == ["--scan"] and len(argv) > 2:
        return house3d_cli.run("scan", *engine_allowed(argv[1:])).returncode
    if len(argv) == 2 and not argv[0].startswith("--"):
        return house3d_cli.run("viewer", *argv).returncode
    print(__doc__.split("\n\n")[1], file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
