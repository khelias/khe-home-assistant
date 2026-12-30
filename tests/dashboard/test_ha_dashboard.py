"""Tests of scripts/ha-dashboard.py's merge of the house file into the 3D card model, and of when it saves.

Run from the repo root: python3 -I -m unittest discover -s tests/dashboard
"""

import asyncio
import contextlib
import copy
import io
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import house3d_cli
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


def card_car(config):
    return config["views"][0]["cards"][0]["house"]["model"]["car"]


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

    def test_a_half_written_car_stops_the_save(self):
        ids = {k: f"sensor.test_{k}" for k in self.ha.CAR_IDS}
        car = {**ids, **{k: [["binary_sensor.test", "uks"]] for k in self.ha.CAR_LISTS}}
        with contextlib.redirect_stderr(io.StringIO()) as said:
            self.ha.check_car(None)
        self.assertIn("no car", said.getvalue())
        self.ha.check_car(car)
        for bad in (
            {k: v for k, v in car.items() if k != "fuel"},
            {**car, "lock": "test"},
            {**car, "shut": ["binary_sensor.test"]},
            {**car, "tyres": [["test", "rehv"]]},
            {**car, "shut": []},
        ):
            with self.assertRaises(SystemExit):
                self.ha.check_car(bad)

    def test_the_dashboard_is_saved_with_its_first_page_or_not_at_all(self):
        config = {"views": [{"path": "maja"}, {"path": "susteem"}]}
        self.ha.local_config = lambda: config
        self.ha.missing_files = lambda: []
        self.assertEqual(self.ha.job([]), (config, "lovelace"))
        with self.assertRaises(SystemExit):
            self.ha.job(["--other"])
        del config["views"][0]
        with self.assertRaises(SystemExit):
            self.ha.job([])

    def test_a_missing_local_file_stops_the_save_and_is_named(self):
        self.ha.local_config = lambda: {"views": [{"path": "maja"}]}
        with tempfile.TemporaryDirectory() as folder:
            self.ha._path = lambda name: str(Path(folder) / name)
            for name in self.ha.LOCAL_FILES:
                Path(folder, name).write_text("{}")
            self.ha.job([])
            for name in self.ha.LOCAL_FILES:
                Path(folder, name).unlink()
                with self.assertRaises(SystemExit) as stop:
                    self.ha.job([])
                self.assertIn(name, str(stop.exception.code))
                self.assertIn("nothing saved", str(stop.exception.code))
                with contextlib.redirect_stderr(io.StringIO()) as said:
                    self.assertEqual(self.ha.job(["--allow-missing"])[1], "lovelace")
                self.assertIn(name, said.getvalue())
                Path(folder, name).write_text("{}")

    def test_allow_missing_does_not_save_without_the_first_page(self):
        self.ha.local_config = lambda: {"views": [{"path": "susteem"}]}
        with self.assertRaises(SystemExit):
            self.ha.job(["--allow-missing"])

    def test_local_config_gives_the_3d_cars_entity_from_the_house_file(self):
        files = {"ha-house.json": {"car_entity": "switch.test_stand_in"}, "ha-people.json": []}
        self.ha._local = lambda name, default: files.get(name, default)
        self.ha.house3d_card_model = model_without_car_entity
        self.assertEqual(card_car(self.ha.local_config())["entity"], "switch.test_stand_in")


class HomeAssistant:
    """The websocket of an HA that answers the save with `saved`."""

    def __init__(self, saved):
        read = {"success": True, "result": {"views": [{"title": "Maja", "cards": []}]}}
        self.answers = [{"type": "auth_required"}, {"type": "auth_ok"}]
        self.answers += [{"id": 1, **saved}, {"id": 2, **read}]

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def send(self, _):
        pass

    async def recv(self):
        return json.dumps(self.answers.pop(0))


class Save(unittest.TestCase):
    def save(self, answer):
        ha = load_ha_dashboard()
        ha.TOKEN = "test"
        ha.websockets = SimpleNamespace(connect=lambda *a, **k: HomeAssistant(answer))
        with contextlib.redirect_stdout(io.StringIO()) as said:
            asyncio.run(ha.main({}, "lovelace"))
        return said.getvalue()

    def test_a_refused_save_exits_with_the_error(self):
        with self.assertRaises(SystemExit) as stop:
            self.save({"success": False, "error": {"code": "unauthorized"}})
        self.assertIn("unauthorized", str(stop.exception.code))

    def test_an_accepted_save_says_ok(self):
        self.assertIn("save: ok", self.save({"success": True}))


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

    def test_local_config_is_the_house_page_and_what_it_leads_to(self):
        self.ha.house3d_card_model = model_without_car_entity
        config = self.ha.local_config()
        self.assertEqual(
            sorted(set(self.read)), ["ha-house.json", "ha-people.json", "house3d-baked.json"]
        )
        paths = [v["path"] for v in config["views"]]
        self.assertEqual(paths[:2], ["maja", "susteem"])
        self.assertNotIn("maja-3d", paths)

    def test_without_a_model_no_3d_view_and_no_hero(self):
        self.ha.house3d_card_model = lambda: None
        config = self.ha.local_config()
        self.assertNotIn("maja-3d", [v["path"] for v in config["views"]])
        cards = config["views"][0]["sections"][0]["cards"]
        self.assertNotIn("custom:house3d-card", [c["type"] for c in cards])
        self.assertNotIn('"baked"', json.dumps(config))

    def baked(self, model_hash):
        self.files["house3d-baked.json"] = {"dir": "house3d/a1b2", "model": model_hash}

    def test_the_house_gets_the_set_made_from_the_model_before_the_car_entity(self):
        self.ha.house3d_card_model = model_without_car_entity
        self.ha.house3d_model_hash = lambda: "the-model"
        self.baked("the-model")
        house = self.ha.local_config()["views"][0]["cards"][0]["house"]
        self.assertEqual(house["baked"], {"dir": "house3d/a1b2", "model": "the-model"})

    def test_the_model_hash_is_the_engines_of_the_model_file(self):
        self.ha.house3d_model_path = lambda: str(FIXTURE)
        self.assertEqual(self.ha.house3d_model_hash(), house3d_cli.card_model_hash(FIXTURE))
        self.assertRegex(self.ha.house3d_model_hash(), r"^[0-9a-f]{64}$")

    def test_a_set_made_from_another_model_or_none_leaves_the_cards_in_foto(self):
        self.ha.house3d_card_model = model_without_car_entity
        self.ha.house3d_model_hash = lambda: "the-model"
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.baked("another")
            config = self.ha.local_config()
        self.assertIn("another model", err.getvalue())
        self.assertNotIn('"baked"', json.dumps(config))
        # each season's set stands or falls alone
        fits, stale = {"dir": "house3d/c3d4", "model": "the-model"}, {"dir": "d", "model": "x"}
        known = self.files["house3d-baked.json"]
        for others, left in (
            ({"summer": fits, "autumn": stale}, {"seasons": {"summer": fits}}),
            ({"autumn": stale}, None),
        ):
            self.files["house3d-baked.json"] = {**known, "seasons": others}
            with contextlib.redirect_stderr(io.StringIO()) as err:
                config = self.ha.local_config()
            self.assertIn("winter, autumn", err.getvalue())
            self.assertEqual(config["views"][0]["cards"][0]["house"].get("baked"), left)
        # and so does each with a layer, its season's plain one or not
        self.files["house3d-baked.json"] = {
            **known,
            "with": {"winter+future": fits, "summer+surroundings": stale},
        }
        with contextlib.redirect_stderr(io.StringIO()) as err:
            config = self.ha.local_config()
        self.assertIn("winter, summer+surroundings", err.getvalue())
        self.assertEqual(
            config["views"][0]["cards"][0]["house"]["baked"], {"with": {"winter+future": fits}}
        )
        del self.files["house3d-baked.json"]
        self.assertNotIn('"baked"', json.dumps(self.ha.local_config()))


if __name__ == "__main__":
    unittest.main()
