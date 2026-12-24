"""Tests of the trial dashboard (ADR-023): nothing of today's pages is lost in it, and it is saved alone."""

import json
import unittest
from pathlib import Path

from helpers import ENTITY_ID, HOUSE, PEOPLE, fixture_model, linked, walk

import dashboard as D
from dashboard import entities as E

MODEL = fixture_model()
OVERVIEW = D.overview(HOUSE, PEOPLE, MODEL)
TRIAL = D.trial(HOUSE, PEOPLE, MODEL)
PAGE = TRIAL["views"][0]["cards"][0]

# the pages the trial replaces; the settings, the camera pages and Süsteem stay, linked, and the 3D view stays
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
        # the 3D view's switches are in Õu, its page only in HA's own tabs until the old pages go
        self.assertEqual(stays - linked(TRIAL), {f"/lovelace/{E.HOUSE3D_PATH}"})

    def test_it_is_one_panel_of_its_own(self):
        (view,) = TRIAL["views"]
        self.assertEqual((view["type"], len(view["cards"])), ("panel", 1))
        self.assertEqual(PAGE["type"], "custom:khe-house-page")

    def test_it_comes_first_in_the_houses_dashboard_and_the_overview_follows_whole(self):
        live = D.live(HOUSE, PEOPLE, MODEL)
        self.assertEqual(live["views"], TRIAL["views"] + OVERVIEW["views"])
        paths = [v["path"] for v in live["views"]]
        self.assertEqual(len(paths), len(set(paths)))
        self.assertIn("/lovelace/kodu", linked(TRIAL))

    def test_without_the_old_pages_what_the_page_leads_to_stays(self):
        live = D.live(HOUSE, PEOPLE, MODEL, old=False)
        self.assertEqual(
            live["views"][1:], [v for v in OVERVIEW["views"] if v["path"] not in PAGES]
        )
        page = live["views"][0]["cards"][0]
        links = PAGE["settings"]["links"]
        self.assertEqual(page["settings"]["links"], [n for n in links if not n.get("leaves")])
        self.assertEqual({**page, "settings": 0}, {**PAGE, "settings": 0})
        paths = {f"/lovelace/{v['path']}" for v in live["views"]}
        self.assertEqual(linked(live) - paths, {"/energy"})

    def test_without_a_model_the_overview_stands_alone(self):
        for old in (True, False):
            self.assertEqual(
                D.live(HOUSE, PEOPLE, None, old=old), D.overview(HOUSE, PEOPLE, None)
            )

    def test_a_fresh_copy_every_call(self):
        D.trial(HOUSE, PEOPLE, MODEL)["views"][0]["cards"][0]["kliima"].clear()
        self.assertEqual(D.trial(HOUSE, PEOPLE, MODEL), TRIAL)

    def test_the_baked_set_goes_to_the_house(self):
        baked = {"baked": {"dir": "d", "model": "m"}}
        page = D.trial(HOUSE, PEOPLE, MODEL, baked)["views"][0]["cards"][0]
        self.assertEqual(page["house"]["baked"], baked["baked"])


if __name__ == "__main__":
    unittest.main()
