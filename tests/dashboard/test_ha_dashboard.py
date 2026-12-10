"""Tests of scripts/ha-dashboard.py's merge of the house file into the 3D card model.

Run from the repo root: python3 -I -m unittest discover -s tests/dashboard
"""

import contextlib
import copy
import io
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import house3d_cli
from dashboard import walk
from helpers import card_model

FIXTURE = house3d_cli.FIXTURES / "fixture-model.md"


def load_ha_dashboard():
    spec = importlib.util.spec_from_file_location("ha_dashboard", ROOT / "scripts/ha-dashboard.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def model_without_car_entity():
    model = card_model(FIXTURE)
    del model["car"]["entity"]
    return model


def full_view_card(config):
    (view,) = [v for v in config["views"] if v["path"] == "maja-3d"]
    return view["cards"][0]


def card_car(config):
    return full_view_card(config)["model"]["car"]


class CarEntity(unittest.TestCase):
    def setUp(self):
        self.ha = load_ha_dashboard()

    def test_house_key_fills_a_missing_entity(self):
        model = model_without_car_entity()
        before = copy.deepcopy(model)
        merged = self.ha.with_car_entity(model, "switch.test_stand_in")
        self.assertEqual(merged["car"]["entity"], "switch.test_stand_in")
        self.assertEqual(model, before)

    def test_never_overrides_the_models_entity(self):
        model = model_without_car_entity()
        model["car"]["entity"] = "binary_sensor.test_car_home"
        merged = self.ha.with_car_entity(model, "switch.test_stand_in")
        self.assertEqual(merged["car"]["entity"], "binary_sensor.test_car_home")

    def test_no_key_no_car_or_no_model_leaves_it_alone(self):
        model = model_without_car_entity()
        self.assertNotIn("entity", self.ha.with_car_entity(model, None)["car"])
        del model["car"]
        self.assertNotIn("car", self.ha.with_car_entity(model, "switch.test_stand_in"))
        self.assertIsNone(self.ha.with_car_entity(None, "switch.test_stand_in"))

    def test_a_malformed_key_stops_the_save(self):
        with self.assertRaises(SystemExit):
            self.ha.with_car_entity(model_without_car_entity(), "test_stand_in")

    def test_local_config_gives_the_3d_cars_entity_from_the_house_file(self):
        files = {"ha-house.json": {"car_entity": "switch.test_stand_in"}, "ha-people.json": []}
        self.ha._local = lambda name, default: files.get(name, default)
        self.ha.house3d_card_model = model_without_car_entity
        self.assertEqual(card_car(self.ha.local_config())["entity"], "switch.test_stand_in")


class Overview(unittest.TestCase):
    def setUp(self):
        self.ha = load_ha_dashboard()
        self.read = []
        self.files = {
            "ha-house.json": {"car_entity": "switch.test_stand_in"},
            "ha-people.json": [],
        }
        self.ha._local = lambda name, default: (
            self.read.append(name) or self.files.get(name, default)
        )

    def test_local_config_is_the_overview_of_the_house_files(self):
        self.ha.house3d_card_model = model_without_car_entity
        config = self.ha.local_config()
        self.assertEqual(
            sorted(set(self.read)), ["ha-house.json", "ha-people.json", "house3d-stills.json"]
        )
        self.assertEqual([v["path"] for v in config["views"]][0], "kodu")
        self.assertEqual(config["views"][-1]["path"], "maja-3d")

    def test_the_hero_and_the_3d_view_both_carry_the_car_entity(self):
        self.ha.house3d_card_model = model_without_car_entity
        config = self.ha.local_config()
        cards = config["views"][0]["sections"][0]["cards"]
        (hero,) = [c for c in cards if c["type"] == "custom:house3d-card"]
        self.assertEqual(hero["model"]["car"]["entity"], "switch.test_stand_in")
        self.assertEqual(card_car(config)["entity"], "switch.test_stand_in")

    def test_without_a_model_no_3d_view_and_no_hero(self):
        self.ha.house3d_card_model = lambda: None
        config = self.ha.local_config()
        self.assertNotIn("maja-3d", [v["path"] for v in config["views"]])
        cards = config["views"][0]["sections"][0]["cards"]
        self.assertNotIn("custom:house3d-card", [c["type"] for c in cards])
        self.assertNotIn('"pictures"', json.dumps(config))

    def stills(self, model_hash):
        frames = [
            {"file": "parked-clear-180-10.jpg", "exposure": 1},
            {"file": "away-overcast-10.jpg"},
        ]
        size, camera = [1000, 600], {"position": [0, 11, -13], "target": [7, 2, 3], "fov": 38}
        self.files["house3d-stills.json"] = {
            "format": 1,
            "model": model_hash,
            "size": size,
            "camera": camera,
            "frames": frames,
        }
        return {
            "dir": "house3d",
            "size": size,
            "camera": camera,
            "files": [f["file"] for f in frames],
        }

    def test_the_tablet_hero_alone_gets_the_set_made_from_the_model_before_the_car_entity(self):
        self.ha.house3d_card_model = model_without_car_entity
        self.ha.house3d_model_hash = lambda: "the-model"
        want = self.stills("the-model")
        config = self.ha.local_config()
        heroes = [c for c in walk(config["views"][0]) if c.get("type") == "custom:house3d-card"]
        with_pictures = [c for c in heroes if "pictures" in c]
        self.assertEqual(len(with_pictures), 1)
        (tablet,) = with_pictures
        self.assertEqual(tablet["home_margin"], 0.04)
        self.assertEqual(tablet["pictures"], want)
        self.assertNotIn("pictures", full_view_card(config))

    def test_the_model_hash_is_the_engines_of_the_model_file(self):
        self.ha.house3d_model_path = lambda: str(FIXTURE)
        self.assertEqual(self.ha.house3d_model_hash(), house3d_cli.card_model_hash(FIXTURE))
        self.assertRegex(self.ha.house3d_model_hash(), r"^[0-9a-f]{64}$")

    def test_a_set_made_from_another_model_or_none_leaves_the_pictures_out(self):
        self.ha.house3d_card_model = model_without_car_entity
        self.ha.house3d_model_hash = lambda: "the-model"
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.stills("another")
            config = self.ha.local_config()
        self.assertIn("another model", err.getvalue())
        self.assertNotIn('"pictures"', json.dumps(config))
        del self.files["house3d-stills.json"]
        self.assertNotIn('"pictures"', json.dumps(self.ha.local_config()))


if __name__ == "__main__":
    unittest.main()
