"""Tests of the demo dashboard (scripts/dashboard_demo.py) on the made-up demo house: no
khe-meta, so CI runs them too.

Run from the repo root: python3 -I -m unittest discover -s tests/dashboard
"""

import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import dashboard as dc

a3 = dc
import dashboard_demo as dd
import dashboard_demo_en as en
from helpers import demo_model, linked

# the A3 hero without its inline model, which the demo loads from model.json
HERO = {
    "type": "custom:house3d-card",
    "height": a3.HERO_HEIGHT,
    "stretch": True,
    "full_view": "/lovelace/" + dc.HOUSE3D_PATH,
    "grid_options": {"columns": "full"},
}


# ADR-010's hero, and ADR-018's from four columns, on three and between them, at the demo's own
# widths (the left half at the house's); the one between carries the chips as its overlay
_AT = lambda q: dd.SCREENS.get(q, q)  # noqa: E731
HEROES = [
    *a3.primitives.screened(
        [HERO], _AT(a3.BELOW_FOUR), _AT(a3.NOT_THREE), _AT(a3.NOT_MIDDLE)
    ),
    a3.screen({**HERO, "stretch": "beside"}, _AT(a3.FOUR)),
    a3.screen(HERO, _AT(a3.THREE)),
    a3.screen(HERO, _AT(a3.MIDDLE)),
]


def view(config, path):
    (v,) = [v for v in config["views"] if v["path"] == path]
    return v


def heroes(config):
    """The 3D cards without the overlay and the home margin, after checking the overlay is the
    chips card of the narrow first section drawn compact."""
    house3d = [c for c in cards(config) if c["type"] == "custom:house3d-card"]
    (overlay,) = [c["overlay"] for c in house3d if "overlay" in c]
    narrow = view(config, "kodu")["sections"][0]["cards"][-1]
    plain = {k: v for k, v in narrow.items() if k != "visibility"}
    assert overlay == {**plain, "part": "compact"}, overlay
    return [{k: v for k, v in c.items() if k not in ("overlay", "home_margin")} for c in house3d]


def strings(o, key=None):
    """(key, string) for every string value, perform_action values left out."""
    if isinstance(o, dict):
        for k, v in o.items():
            if k != "perform_action":
                yield from strings(v, k)
    elif isinstance(o, list):
        for v in o:
            yield from strings(v, key)
    elif isinstance(o, str):
        yield key, o


def cards(o):
    """Every dict in the config that has a type, nested ones included."""
    if isinstance(o, dict):
        if isinstance(o.get("type"), str):
            yield o
        for v in o.values():
            yield from cards(v)
    elif isinstance(o, list):
        for v in o:
            yield from cards(v)


def is_id(s):
    return bool(dd.ID.match(s) or (dd.STAT.match(s) and not s.startswith("mdi:")))


MODEL = demo_model()
# with the pages the house page replaced, which the house still has; DEMO is what khe.ee shows
CONFIG = dd.demo_config(MODEL, old=True)
DEMO = dd.demo_config(MODEL)
DEMO_CAMERAS = dc.camera_views(dc.House(dd.DEMO_HOUSE, dd.DEMO_PEOPLE))
# the demo has one entity per camera, so a still comes from the camera itself
DEMO_STILLS = {
    k: dd.CATALOGUE[v]["id"]
    for k, v in dc.camera_stills(dc.House(dd.DEMO_HOUSE, dd.DEMO_PEOPLE)).items()
}
STATES = dd.demo_states(MODEL)["states"]
SERIES = dd.demo_series()
DEMO_IDS = {d["entity"] for d in MODEL["devices"]} | {MODEL["car"]["entity"]}
CONFIG_EN = dd.demo_config_en(MODEL, old=True)
DEMO_EN = dd.demo_config_en(MODEL)
STATES_EN = dd.demo_states_en(MODEL)
SERIES_EN = dd.demo_series_en()
MODEL_EN = dd.demo_model_en(MODEL)
ESTONIAN = re.compile("[õäöüšžÕÄÖÜŠŽ]")


def pairs(a, b, key=None):
    """(key, Estonian, English) for every string at the same place in two same-shaped trees."""
    if isinstance(a, dict):
        for k in a:
            yield from pairs(a[k], b[k], k)
    elif isinstance(a, list):
        for x, y in zip(a, b, strict=True):
            yield from pairs(x, y, key)
    elif isinstance(a, str):
        yield key, a, b


class DemoConfig(unittest.TestCase):
    def test_every_id_is_a_demo_or_fixture_id_with_a_state(self):
        demo_ids = {e["id"] for e in dd.CATALOGUE.values()} | set(dd.STATISTICS.values())
        for _, s in strings(CONFIG):
            if is_id(s):
                self.assertTrue(s in demo_ids or s in DEMO_IDS, s)
                if dd.ID.match(s):
                    self.assertIn(s, STATES, s)

    def test_no_template_or_script_survives(self):
        text = json.dumps(CONFIG, ensure_ascii=False)
        for bad in ("{{", "{%", "data_generator", "callWS"):
            self.assertNotIn(bad, text)
        self.assertEqual(
            heroes(CONFIG),
            [
                *({**c, "views": DEMO_CAMERAS, "stills": DEMO_STILLS} for c in HEROES),
                {
                    "type": "custom:house3d-card",
                    "views": DEMO_CAMERAS,
                    "stills": DEMO_STILLS,
                    "tufts": False,
                },
            ],
        )

    def test_four_columns_at_the_demos_own_width(self):
        queries = {s for k, s in strings(CONFIG) if k == "media_query"}
        self.assertFalse(set(dd.SCREENS) & queries)

    def test_every_id_the_generator_emits_is_catalogued(self):
        # without the model: the 3D card carries it inline, fixture ids and all
        raw = a3.overview(dd.DEMO_HOUSE, dd.DEMO_PEOPLE, None)
        missing = sorted(
            {
                s
                for _, s in strings(raw)
                if is_id(s) and s not in dd.CATALOGUE and s not in dd.STATISTICS
            }
        )
        self.assertEqual(missing, [])

    def test_the_houses_views_in_its_order_a3_first_3d_last(self):
        real = [v["path"] for v in a3.overview(dd.DEMO_HOUSE, dd.DEMO_PEOPLE, MODEL)["views"]]
        demo = [v["path"] for v in CONFIG["views"]]
        self.assertEqual(demo, ["maja", *real])
        self.assertEqual((demo[1], demo[-1]), ("kodu", "maja-3d"))
        self.assertEqual(view(CONFIG, "kodu")["sections"][0]["row_span"], 2)
        for path in ("energia", "soojuspump", "ventilatsioon", "pergola", "valve", "kaamerad"):
            self.assertIn(path, demo)
        self.assertIn("teler", demo)
        self.assertTrue([p for p in demo if p.startswith("kaamera-")])

    def test_the_demo_is_the_house_page_and_what_it_leads_to(self):
        paths = [v["path"] for v in DEMO["views"]]
        self.assertEqual(paths, [v["path"] for v in DEMO_EN["views"]])
        self.assertEqual((paths[0], paths[-1]), ("maja", "maja-3d"))
        self.assertEqual(set(paths) & set(dc.OLD_PAGES), set())
        self.assertEqual(
            [v for v in DEMO["views"] if v["path"] != "maja"],
            [v for v in CONFIG["views"] if v["path"] in paths and v["path"] != "maja"],
        )
        # every link leads to a view of the demo, but HA's own energy page, which it says it has not
        self.assertEqual(linked(DEMO) - {f"/lovelace/{p}" for p in paths}, {"/energy"})
        self.assertNotIn("Vanad lehed", json.dumps(DEMO, ensure_ascii=False))
        # and an address of a page it replaced still leads somewhere: to its place, or one of its name
        moved = re.search(r"const MOVED = \{(.*?)\}", (ROOT / "demo/demo.js").read_text()).group(1)
        self.assertEqual(set(re.findall(r"(\w+):", moved)) | {"energia"}, set(dc.OLD_PAGES))
        # the page brings the model, once for all its 3D cards
        self.assertNotIn("model", DEMO["views"][0]["cards"][0]["house"])

    def test_the_baked_set_goes_to_every_3d_card(self):
        baked = {"url": "./baked/{file}?v=1", "model": "hash"}
        for build in (dd.demo_config, dd.demo_config_en):
            demo = build(MODEL, baked)
            self.assertEqual(demo["views"][0]["cards"][0]["house"]["baked"], baked)
            self.assertEqual(demo["views"][-1]["cards"][0]["baked"], baked)

    def test_selects_and_numbers_hold_valid_states(self):
        for e, st in STATES.items():
            domain, a = e.split(".")[0], st["attributes"]
            if domain in ("select", "input_select"):
                self.assertIn(st["state"], a["options"], e)
            if domain in ("number", "input_number"):
                self.assertTrue(a["min"] <= float(st["state"]) <= a["max"], e)

    def test_series_cover_every_chart(self):
        wanted = set()
        for c in cards(CONFIG):
            if c["type"] in ("statistics-graph", "history-graph"):
                wanted |= {x["entity"] for x in c["entities"]}
            if c["type"] == "custom:apexcharts-card":
                wanted |= {f"{x['entity']}|{x['name']}" for x in c["series"]}
        # no view draws a stock chart; a new one must have its series
        self.assertEqual(sorted(wanted - set(SERIES)), [])

    def test_state_content_keys_exist_on_their_states(self):
        for c in cards(CONFIG):
            sc = c.get("state_content")
            if not sc:
                continue
            for k in [sc] if isinstance(sc, str) else sc:
                if k in ("state", "name", "last_changed", "last_updated"):
                    continue
                self.assertIn(k, STATES[c["entity"]]["attributes"], (c["entity"], k))

    def test_no_private_label_survives(self):
        for _, s in strings(CONFIG):
            for label in dd.LABELS:
                self.assertNotIn(label, s)

    def test_the_real_config_is_unchanged_by_the_demo(self):
        before = json.dumps(dc.overview({}, [], MODEL), ensure_ascii=False)
        dd.demo_config(MODEL)
        self.assertEqual(json.dumps(dc.overview({}, [], MODEL), ensure_ascii=False), before)

    def test_an_uncatalogued_id_fails_the_build(self):
        with self.assertRaises(KeyError):
            dd._walk({"type": "tile", "entity": "sensor.not_in_the_catalogue"})
        with self.assertRaises(ValueError):
            dd._walk({"type": "markdown", "content": "{{ states('sensor.x') }}"})

    def test_mirrors_follow_catalogued_selects(self):
        for target, m in dd.demo_states(MODEL)["mirrors"].items():
            self.assertIn(target, STATES)
            self.assertIn(m["from"], STATES)
            self.assertEqual(STATES[target]["state"], m["map"][STATES[m["from"]]["state"]])

    def test_pergolas_tones_rain_and_rules_are_the_houses(self):
        for real in (dc.TONE, "input_select.pergola_ohtune_toon"):
            self.assertEqual(STATES[dd.CATALOGUE[real]["id"]]["attributes"]["options"], a3.TONES)
        for real in (dc.RAIN_NOW, dc.RAIN_2H):
            a = STATES[dd.CATALOGUE[real]["id"]]["attributes"]
            self.assertEqual((a["unit_of_measurement"], a["device_class"]), ("mm", "precipitation"))
        rec = dd.demo_recorder()
        self.assertEqual(rec["weather"]["entity"], dd.CATALOGUE[dc.WEATHER]["id"])
        self.assertEqual(
            set(rec["rules"]),
            {dd.CATALOGUE[e]["id"] for e in (dc.RAIN_RULE, dc.SUNSET_RULE, dc.DHW_RULE)},
        )
        # the scenario player finds a rule by its alias
        for e, alias, pkg in (
            (dc.RAIN_RULE, "Pergola: vihm sulgeb katuse", "pergola.yaml"),
            (dc.SUNSET_RULE, "Pergola: valgustus loojangul", "pergola.yaml"),
            (dc.DHW_RULE, "Boiler: hinnajuhtimine", "heating_price.yaml"),
        ):
            self.assertEqual(dd.CATALOGUE[e]["attributes"]["friendly_name"], alias)
            self.assertIn(f'alias: "{alias}"', (ROOT / "config/packages" / pkg).read_text())


class DemoEnglish(unittest.TestCase):
    def test_no_visible_string_stays_estonian_unless_the_same_in_both(self):
        found = list(pairs(CONFIG, CONFIG_EN))
        visible = [(k, a, b) for k, a, b in found if k in dd.VISIBLE or k == "content"]
        self.assertTrue(visible)
        for k, a, b in visible:
            if a == b and not is_id(a):
                self.assertIn(a, en.SAME, k)
        for e, st in STATES.items():
            a, b = st["attributes"]["friendly_name"], STATES_EN["states"][e]["attributes"]
            if a == b["friendly_name"]:
                self.assertIn(a, en.SAME, e)
        texts = ("rooms", "devices", "car", "future")
        for k, a, b in pairs({t: MODEL[t] for t in texts}, {t: MODEL_EN[t] for t in texts}):
            if k in ("name", "facts") and a == b:
                self.assertIn(a, en.SAME, k)

    def test_the_english_files_hold_no_estonian_letter(self):
        for name, o in (("config", CONFIG_EN), ("states", STATES_EN), ("model", MODEL_EN)):
            text = json.dumps(o, ensure_ascii=False)
            self.assertIsNone(ESTONIAN.search(text), (name, ESTONIAN.findall(text)[:5]))

    def test_an_unmapped_visible_string_or_state_word_fails_the_build(self):
        with self.assertRaises(KeyError):
            dd._walk_en({"type": "tile", "name": "Pole tõlget"})
        with self.assertRaises(KeyError):
            dd._walk_en({"type": "markdown", "content": "Pole tõlget"})
        with self.assertRaises(KeyError):
            dd._word("Pole tõlget")
        for bad in ("T", " "):
            with self.assertRaises(KeyError):
                dd._word(bad)
        for raw in ("", "armed_away", "21", "13.6", "-5", "23:00:00", "2026-10-14 16:20:00", "!OK"):
            self.assertEqual(dd._word(raw), raw)
        self.assertEqual(dd._word("!Eemal"), "!Away", "a pattern keeps its marks")

    def test_the_3d_card_is_english(self):
        self.assertEqual(
            heroes(CONFIG_EN),
            [
                *(
                    {**c, "views": DEMO_CAMERAS, "stills": DEMO_STILLS, "language": "en"}
                    for c in HEROES
                ),
                {
                    "type": "custom:house3d-card",
                    "views": DEMO_CAMERAS,
                    "stills": DEMO_STILLS,
                    "tufts": False,
                    "language": "en",
                },
            ],
        )

    def test_the_houses_own_cards_are_english(self):
        khe = [c for c in cards(CONFIG_EN) if c["type"].startswith("custom:khe-")]
        self.assertGreater(len(khe), 20)
        self.assertEqual({c.get("language") for c in khe}, {"en"})
        self.assertNotIn("language", json.dumps(CONFIG))

    def test_the_price_level_words_are_english_and_ordered(self):
        levels = STATES_EN["levels"]
        self.assertEqual([w for _, w in levels], [en.WORDS[w] for _, w in dd.LEVELS])
        bounds = [at for at, _ in levels]
        self.assertEqual(bounds[-1], None)
        self.assertEqual(bounds[:-1], sorted(bounds[:-1]))

    def test_series_cover_every_english_chart(self):
        wanted = set()
        for c in cards(CONFIG_EN):
            if c["type"] == "custom:apexcharts-card":
                wanted |= {f"{x['entity']}|{x['name']}" for x in c["series"]}
        self.assertEqual(sorted(wanted - set(SERIES_EN)), [])
        self.assertEqual(len(SERIES_EN), len(SERIES))

    def test_selects_hold_their_options_and_mirrors_follow(self):
        states = STATES_EN["states"]
        for e, st in states.items():
            if e.split(".")[0] in ("select", "input_select"):
                self.assertIn(st["state"], st["attributes"]["options"], e)
        for target, m in STATES_EN["mirrors"].items():
            self.assertEqual(states[target]["state"], m["map"][states[m["from"]]["state"]])

    def test_a_modes_option_is_the_english_state_word_of_its_select(self):
        lights = [c for c in cards(CONFIG_EN) if c.get("modes_entity")]
        states = STATES_EN["states"]
        for light in lights:
            options = states[light["modes_entity"]]["attributes"]["options"]
            self.assertEqual([m["option"] for m in light["modes"]], options)
            self.assertEqual([m["name"] for m in light["modes"]], options)
        self.assertEqual(
            {tuple(m["option"] for m in light["modes"]) for light in lights},
            {("Warm", "White"), ("Cosy", "Warm", "White", "Cool")},
        )

    def test_costs_take_a_decimal_point(self):
        a = STATES_EN["states"][dd.CATALOGUE["sensor.maja_sel_kuul"]["id"]]["attributes"]
        self.assertEqual((a["kulu"], a["hind"]), ("41.30 €", "14.4 c/kWh"))
        self.assertIsNone(re.search(r"\d,\d", json.dumps(STATES_EN, ensure_ascii=False)))

    def test_no_private_label_survives(self):
        for _, s in strings(CONFIG_EN):
            for label in dd.LABELS:
                self.assertNotIn(label, s)

    def test_the_real_config_is_unchanged_by_the_english_demo(self):
        before = json.dumps(dc.overview({}, [], MODEL), ensure_ascii=False)
        dd.demo_config_en(MODEL)
        dd.demo_model_en(MODEL)
        self.assertEqual(json.dumps(dc.overview({}, [], MODEL), ensure_ascii=False), before)

    def test_the_houses_overview_is_unchanged_by_the_demo(self):
        before = json.dumps(a3.overview({}, [], MODEL), ensure_ascii=False)
        dd.demo_config(MODEL)
        dd.demo_config_en(MODEL)
        self.assertEqual(json.dumps(a3.overview({}, [], MODEL), ensure_ascii=False), before)


if __name__ == "__main__":
    unittest.main()
