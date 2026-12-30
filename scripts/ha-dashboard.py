#!/usr/bin/env python3
"""Generate and save the house's dashboard ("Ülevaade"), whose first view is the 3D house (ADR-023).

The dashboard is storage-mode config in HA's .storage (backed up nightly by
backup.sh); this script is its source of truth. The config is built by
dashboard.live(): the house page, then Süsteem and the settings and camera subviews it leads to; this script reads their private inputs,
builds and saves. Edit there, run here, and HA picks the new config up live.

Usage:  ha-dashboard.py            (saves dashboard.live() to "lovelace")
        ha-dashboard.py --allow-missing   (saves although a file of ~/.config/khe is missing)
Needs:  python3 with `websockets`, the HA long-lived token in
        ~/.config/khe/ha-token, the family list in ~/.config/khe/ha-people.json,
        the 3D house model (HOUSE3D_MODEL, below), which needs the engine package
        (`npm ci`) and Node 26 or later (HOUSE3D_NODE when `node` is older).
"""

import asyncio
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dashboard
import house3d_cli
from dashboard.entities import CAR_IDS, CAR_LISTS
from house3d_set import by_look, looks_of

HA = "192.168.0.11:8123"
URL = "lovelace"  # the Overview, a dashboard entry since the 2026.9 migration


# This repo is public, so nothing that identifies the house or the family is hard-coded here.
# Untracked local files carry that. Every consumer in dashboard_config degrades to "leave the card
# out" when one is missing, but a save then stops unless --allow-missing says it is meant:
#   ~/.config/khe/ha-house.json   {"cams": [[slug, label], ...] (the first is Kaamerad's large
#                                  still), "phone": "sensor.<device>",
#                                  "nvr_app_url": "<scheme>://", "updates": [["update.<x>", "<name>"]],
#                                  "tv_profiles": [[<picker position>, "<name>"], ...],  (Google TV)
#                                  "car_entity": "<domain>.<id>"}  (the 3D car's entity when the
#                                  model's car has none; without one the card hides the car)
#                                  "car": {"lock", "at", "range", "service", "warning", "fuel",
#                                  "odometer": "<domain>.<id>", "shut", "tyres", "fluids":
#                                  [["<domain>.<id>", "<name>"], ...]}  (the car's panel; `at` is
#                                  where it is; without it a tap on the car drives it in)
#   ~/.config/khe/ha-people.json  [[entity_id, label], ...]
#   ~/.config/khe/house3d-baked.json  where in HA's media each baked house lies and the model
#                                 it was made from, written by scripts/house3d-media.py (ADR-022)
#   HOUSE3D_MODEL                 path to khe-meta's house/house-model.md (the 3D view's walls, rooms and
#                                 devices); unset, the khe-meta checkout beside this repo is used
LOCAL_FILES = ("ha-house.json", "ha-people.json", "house3d-baked.json")


def _path(name):
    return os.path.expanduser("~/.config/khe/" + name)


def missing_files():
    return [name for name in LOCAL_FILES if not os.path.exists(_path(name))]


def _local(name, default):
    path = _path(name)
    return json.load(open(path)) if os.path.exists(path) else default


# The 3D card's model: every layer but the standalone viewer's showcase, with the family's room
# names, so it lives only in HA's .storage. None when there is no model.
def house3d_model_path():
    return os.environ.get("HOUSE3D_MODEL") or str(
        Path(__file__).resolve().parents[2] / "khe-meta/house/house-model.md"
    )


def house3d_card_model():
    path = house3d_model_path()
    if not os.path.exists(path):
        print(
            f"house3d: no model at {path}, the 3D view is left out and nothing is saved",
            file=sys.stderr,
        )
        return None
    problems = house3d_cli.problems(path)
    if problems:
        raise SystemExit("house3d model: " + "; ".join(problems))
    return house3d_cli.card_model(path)


# The hash of the card model, taken from the model file, so before the car's entity goes in, as
# the bake takes it.
def house3d_model_hash():
    return house3d_cli.card_model_hash(house3d_model_path())


# The model's own car entity wins; the house file's only fills a missing one.
def with_car_entity(model, entity):
    car = (model or {}).get("car")
    if not entity or not car or car.get("entity"):
        return model
    if not (isinstance(entity, str) and "." in entity):
        raise SystemExit("ha-house.json: car_entity is not an entity id")
    return {**model, "car": {**car, "entity": entity}}


# A half-written car would save a panel that breaks the page.
def check_car(car):
    if car is None:
        print(
            "ha-house.json: no car, its panel is left out (saving drops one another machine put up)",
            file=sys.stderr,
        )
        return
    try:
        ids = [car[k] for k in CAR_IDS] + [e for k in CAR_LISTS for e, _ in car[k]]
    except (KeyError, TypeError, ValueError) as e:
        raise SystemExit(f"ha-house.json: the car lacks a part: {e!r}") from None
    if empty := [k for k in CAR_LISTS if not car[k]]:
        raise SystemExit(f"ha-house.json: the car has nothing in {empty}")
    if bad := [e for e in ids if not (isinstance(e, str) and "." in e)]:
        raise SystemExit(f"ha-house.json: the car has what is no entity id: {bad}")


# The 3D cards' baked sets (ADR-022), those made from this model; a card shows Foto for a look without one.
def house3d_baked(model, baked):
    if model is None:
        return None
    if not baked:
        print(
            "house3d: no house3d-baked.json on this machine, the cards show Foto "
            "(saved so, a baked house another machine put up is dropped)",
            file=sys.stderr,
        )
        return None
    model_hash, sets = house3d_model_hash(), looks_of(baked)
    stale = [s for s, one in sets.items() if one["model"] != model_hash]
    if stale:
        print(
            f"house3d: the baked house of {', '.join(stale)} was made from another model, "
            "the cards show Foto then",
            file=sys.stderr,
        )
    fit = {s: one for s, one in sets.items() if s not in stale}
    return {"baked": by_look(fit)} if fit else None


def local_config(build=dashboard.live):
    """The real dashboard: live() with the local house files and the model; trial() takes the same."""
    house = _local("ha-house.json", {})
    model = house3d_card_model()
    baked = house3d_baked(model, _local("house3d-baked.json", None))
    model = with_car_entity(model, house.get("car_entity"))
    check_car(house.get("car"))
    return build(house, _local("ha-people.json", []), model, baked)


def job(args):
    """What there is to save, and where: main()'s own."""
    if args not in ([], ["--allow-missing"]):
        sys.exit(__doc__)
    if missing := missing_files():
        named = ", ".join(map(_path, missing))
        if not args:
            sys.exit(
                f"ha-dashboard: no {named}, nothing saved: what they carry would leave the live "
                "dashboard (--allow-missing saves without)"
            )
        print(f"ha-dashboard: saving without {named}", file=sys.stderr)
    config = local_config()
    # without the model the first page would go from a live dashboard, and the save would still say ok
    if config["views"][0]["path"] != "maja":
        sys.exit("ha-dashboard: the first page needs the house model, nothing saved")
    return config, URL


async def main(config, url_path):
    async with websockets.connect(f"ws://{HA}/api/websocket", max_size=2**24) as ws:
        await ws.recv()
        await ws.send(json.dumps({"type": "auth", "access_token": TOKEN}))
        assert json.loads(await ws.recv())["type"] == "auth_ok"
        mid = [0]

        async def call(**msg):
            mid[0] += 1
            msg["id"] = mid[0]
            await ws.send(json.dumps(msg))
            while True:
                r = json.loads(await ws.recv())
                if r.get("id") == mid[0]:
                    return r

        r = await call(type="lovelace/config/save", url_path=url_path, config=config)
        if not r.get("success"):
            sys.exit(f"ha-dashboard: Home Assistant refused the save: {r.get('error')}")
        print("save: ok")
        r = await call(type="lovelace/config", url_path=url_path)
        v = r["result"]["views"]
        print(
            "views:",
            [x["title"] for x in v],
            "| cards:",
            sum(len(c["cards"]) for x in v for c in x.get("sections", [x])),
        )


if __name__ == "__main__":
    import websockets

    TOKEN = Path("~/.config/khe/ha-token").expanduser().read_text().strip()
    asyncio.run(main(*job(sys.argv[1:])))
