#!/usr/bin/env python3
"""Generate and save the house's dashboard, the Overview ("Ülevaade"), whose first view is A3.

The dashboard is storage-mode config in HA's .storage (backed up nightly by
backup.sh); this script is its source of truth. The config is built by
dashboard.overview() (ADR-007): the A3 views first, then Süsteem, settings and camera subviews,
and the 3D view last; this script reads their private inputs,
builds and saves. Edit there, run here, and HA picks the new config up live.

Usage:  ha-dashboard.py            (saves the Overview to "lovelace")
Needs:  python3 with `websockets`, the HA long-lived token in
        ~/.config/khe/ha-token, optional family list in ~/.config/khe/ha-people.json,
        optional 3D house model (HOUSE3D_MODEL, below), which needs the engine package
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

HA = "192.168.0.11:8123"
URL = "lovelace"  # the Overview, a dashboard entry since the 2026.9 migration
# the media_dirs folder (config/configuration.yaml) holding the tablet hero's pictures (ADR-019)
PICTURES = "house3d"


# This repo is public, so nothing that identifies the house or the family is hard-coded here.
# Two untracked local files carry that, and every consumer in dashboard_config degrades to
# "leave the card out" when they are missing:
#   ~/.config/khe/ha-house.json   {"cams": [[slug, label], ...] (the first is Kaamerad's large
#                                  still), "phone": "sensor.<device>",
#                                  "nvr_app_url": "<scheme>://", "updates": [["update.<x>", "<name>"]],
#                                  "tv_profiles": [[<picker position>, "<name>"], ...],  (Google TV)
#                                  "car_entity": "<domain>.<id>"}  (the 3D car's entity when the
#                                  model's car has none; without one the card hides the car)
#   ~/.config/khe/ha-people.json  [[entity_id, label], ...]
#   ~/.config/khe/house3d-stills.json  the index.json of the tablet hero's set of pictures
#                                 (khe-house3d scripts/house3d-stills.sh); the set itself lives
#                                 in HA's media folder PICTURES
#   HOUSE3D_MODEL                 path to khe-meta's house/house-model.md (the 3D view's walls, rooms and
#                                 devices); unset, the khe-meta checkout beside this repo is used
def _local(name, default):
    path = os.path.expanduser("~/.config/khe/" + name)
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
            f"house3d: no model at {path}, the 3D view is left out (saving removes a live one)",
            file=sys.stderr,
        )
        return None
    problems = house3d_cli.problems(path)
    if problems:
        raise SystemExit("house3d model: " + "; ".join(problems))
    return house3d_cli.card_model(path)


# The hash of the card model, taken from the model file, so before the car's entity goes in, as
# the stills tool takes it.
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


# The tablet hero's pictures (ADR-019) from the set's index, when the set was made from this model;
# HA's media view serves images only, so the card gets the index here.
def house3d_pictures(model, index):
    if model is None or not index:
        return None
    if index.get("model") != house3d_model_hash():
        print(
            "house3d: the pictures were made from another model, the tablet shows the live house",
            file=sys.stderr,
        )
        return None
    files = [f["file"] for f in index["frames"]]
    return {
        "pictures": {
            "dir": PICTURES,
            "size": index["size"],
            "camera": index["camera"],
            "files": files,
        }
    }


def local_config():
    """The real dashboard: overview() with the local house files and the model."""
    house = _local("ha-house.json", {})
    model = house3d_card_model()
    pictures = house3d_pictures(model, _local("house3d-stills.json", None))
    model = with_car_entity(model, house.get("car_entity"))
    return dashboard.overview(house, _local("ha-people.json", []), model, pictures)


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
        print("save:", "ok" if r.get("success") else r.get("error"))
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
    if sys.argv[1:]:
        sys.exit(__doc__)
    asyncio.run(main(local_config(), URL))
