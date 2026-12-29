"""Tests of the trial dashboard (ADR-023): nothing of today's pages is lost in it, and it is saved alone."""

import json
import re
import unittest
from pathlib import Path

from helpers import ENTITY_ID, HOUSE, PEOPLE, ROOT, fixture_model, linked, walk

import dashboard as D
from dashboard import entities as E

MODEL = fixture_model()
OVERVIEW = D.overview(HOUSE, PEOPLE, MODEL)
TRIAL = D.trial(HOUSE, PEOPLE, MODEL)
PAGE = TRIAL["views"][0]["cards"][0]

# the pages the trial replaced; the settings, the camera pages and Süsteem stay, linked
PAGES = set(D.OLD_PAGES)

# what today's pages name and the trial does not, each with why
DROPPED = {
    E.LEAVING: "Kodu's heating water, which Kliima shows from Soojuspump's sensor of the same water",
    E.TV_RULES[0][0]: "the row that led to the TV light's settings; the settings panel links there",
}


def ids(node):
    """Every entity id and statistic the node names, as a value, in a list or as a key."""
    out = set()
    for n in walk(node):
        out |= set(n)
        for v in n.values():
            out |= {x for x in (v if isinstance(v, list) else [v]) if isinstance(x, str)}
    return {i for i in out if ENTITY_ID.match(i) and not i.startswith("mdi:")}


def actions(node):
    """{(service, target, data, confirmation)} of every service an action of the node calls."""
    return {
        (
            n["perform_action"],
            json.dumps(n.get("target"), sort_keys=True),
            json.dumps(n.get("data") or {}, sort_keys=True),
            (n.get("confirmation") or {}).get("text"),
        )
        for n in walk(node)
        if n.get("perform_action")
    }


def confirmed(node):
    """{(option, confirmation)} of every choice the node asks about."""
    return {(n["option"], n["confirm"]) for n in walk(node) if n.get("confirm")}


def attributes(node):
    """{(entity, attribute)} the node reads by name."""
    return {
        (n["entity"], n["attribute"]) for n in walk(node) if n.get("attribute") and "entity" in n
    }


OLD = [v for v in OVERVIEW["views"] if v["path"] in PAGES]


class Trial(unittest.TestCase):
    def test_every_page_it_replaces_is_there(self):
        self.assertEqual({v["path"] for v in OLD}, PAGES)

    def test_every_entity_and_statistic_of_todays_pages_is_in_it(self):
        self.assertEqual(ids(OLD) - ids(TRIAL), set(DROPPED))

    def test_every_action_is_in_it_with_its_confirmation(self):
        self.assertEqual(actions(OLD) - actions(TRIAL), set())
        self.assertTrue(confirmed(OLD))
        self.assertEqual(confirmed(OLD) - confirmed(TRIAL), set())

    def test_every_switch_is_in_it(self):
        switches = {
            n["entity"] for n in walk(OLD) if n.get("switch") and isinstance(n.get("entity"), str)
        }
        self.assertTrue(switches)
        own = {
            PAGE["kliima"]["heating"]["auto"]["entity"],
            PAGE["kliima"]["water"]["auto"]["entity"],
        }
        self.assertEqual(switches, own | {r["entity"] for r in PAGE["ou"]["rules"]})

    def test_the_attributes_todays_pages_read_are_read_by_its_places(self):
        # read in the cards' code: kliima.js the advice, the target and the rule, ou.js the rules
        read = {
            (E.SHADOW_OFFSET, "pohjus"),
            (E.SHADOW_DHW, "reziim"),
            (E.DHW, "temperature"),
            (E.DHW_RULE, "last_triggered"),
            (E.RAIN_RULE, "last_triggered"),
            (E.SUNSET_RULE, "last_triggered"),
        }
        self.assertEqual(attributes(OLD), read)
        parts = Path(__file__).parents[2] / "cards" / "parts"
        code = {
            E.RAIN_RULE: parts / "ou.js",
            E.SUNSET_RULE: parts / "ou.js",
        }
        for entity, attribute in read:
            with self.subTest(entity=entity, attribute=attribute):
                self.assertIn(entity, ids(TRIAL))
                text = code.get(entity, parts / "kliima.js").read_text(encoding="utf8")
                self.assertRegex(text, rf"[.']{attribute}\b")

    def test_every_page_that_stays_is_linked(self):
        stays = {f"/lovelace/{v['path']}" for v in OVERVIEW["views"] if v["path"] not in PAGES}
        # the 3D view's switches are in Õu, its page only in the demo
        self.assertEqual(stays - linked(TRIAL), {f"/lovelace/{E.HOUSE3D_PATH}"})

    def test_it_is_one_panel_of_its_own(self):
        (view,) = TRIAL["views"]
        self.assertEqual((view["type"], len(view["cards"])), ("panel", 1))
        self.assertEqual(PAGE["type"], "custom:khe-house-page")

    def test_it_comes_first_in_the_houses_dashboard_and_what_it_leads_to_follows(self):
        live = D.live(HOUSE, PEOPLE, MODEL)
        gone = PAGES | {E.HOUSE3D_PATH}
        self.assertEqual(
            live["views"],
            TRIAL["views"] + [v for v in OVERVIEW["views"] if v["path"] not in gone],
        )
        paths = [f"/lovelace/{v['path']}" for v in live["views"]]
        self.assertEqual(len(paths), len(set(paths)))
        self.assertEqual(linked(live) - set(paths), {"/energy"})

    def test_the_demo_adds_the_3d_view_and_the_tests_the_old_pages(self):
        plain = D.live(HOUSE, PEOPLE, MODEL)["views"]
        demo = D.live(HOUSE, PEOPLE, MODEL, view3d=True)["views"]
        self.assertEqual(demo, [*plain, OVERVIEW["views"][-1]])
        old = D.live(HOUSE, PEOPLE, MODEL, old=True, view3d=True)["views"]
        self.assertEqual(old[1:], OVERVIEW["views"])
        self.assertIn("/lovelace/kodu", linked(old[0]))

    def test_every_address_a_notification_opens_is_a_view_and_a_place_of_it(self):
        views = {v["path"] for v in D.live(HOUSE, PEOPLE, MODEL)["views"]}
        code = (ROOT / "cards/parts/house.js").read_text(encoding="utf8")
        places = set(re.findall(r"'(\w+)'", re.search(r"const PLACES = \[(.*?)\]", code).group(1)))
        found = set()
        for f in (ROOT / "config/packages").glob("*.yaml"):
            found |= set(re.findall(r"/lovelace/([a-z0-9-]+)(?:#(\w+))?", f.read_text("utf8")))
        self.assertTrue(found)
        self.assertEqual({p for p, _ in found} - views, set())
        self.assertEqual({a for _, a in found if a} - places, set())

    def test_without_a_model_the_overview_stands_alone(self):
        self.assertEqual(D.live(HOUSE, PEOPLE, None), D.overview(HOUSE, PEOPLE, None))

    def test_the_car_has_its_panel_only_when_the_house_file_names_it(self):
        self.assertNotIn("car", PAGE)
        ids_ = {k: f"sensor.test_{k}" for k in ("range", "service", "warning", "fuel", "odometer")}
        lists = {k: [[f"binary_sensor.test_{k}", k]] for k in ("shut", "tyres", "fluids")}
        given = {"lock": "lock.test_car", "at": "device_tracker.test_car", **ids_, **lists}
        car = D.trial({**HOUSE, "car": given}, PEOPLE, MODEL)["views"][0]["cards"][0]["car"]
        named = {e for k, v in given.items() for e in ([v] if isinstance(v, str) else [v[0][0]])}
        self.assertEqual(ids(car), named | {"lock.lock"})
        # it locks after a question, and nothing in it unlocks or starts the car
        self.assertEqual({(a[0], bool(a[3])) for a in actions(car)}, {("lock.lock", True)})

    def test_a_fresh_copy_every_call(self):
        D.trial(HOUSE, PEOPLE, MODEL)["views"][0]["cards"][0]["kliima"].clear()
        self.assertEqual(D.trial(HOUSE, PEOPLE, MODEL), TRIAL)

    def test_the_baked_set_goes_to_the_house(self):
        baked = {"baked": {"dir": "d", "model": "m"}}
        page = D.trial(HOUSE, PEOPLE, MODEL, baked)["views"][0]["cards"][0]
        self.assertEqual(page["house"]["baked"], baked["baked"])


if __name__ == "__main__":
    unittest.main()
