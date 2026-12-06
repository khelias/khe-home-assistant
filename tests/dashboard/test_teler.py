"""Tests of the A3 Teler view (ADR-017)."""

import re
import unicodedata
import unittest

from helpers import (
    H,
    HOUSE,
    MODEL,
    PEOPLE,
    ROOT,
    cards_of,
    ids,
    layout,
    links,
    one_per_band,
    tiles_of,
    walk,
)

import dashboard as D

VIEW = D.build(HOUSE, PEOPLE, MODEL)["views"][0]
OVERVIEW = D.overview(HOUSE, PEOPLE, MODEL)
TELER = D.teler(H)
SETTINGS = next(v for v in OVERVIEW["views"] if v["path"] == D.TV_SETTINGS_PATH)
PACKAGE = (ROOT / "config/packages/telerisein.yaml").read_text()
LIGHT_PACKAGE = (ROOT / "config/packages/teleri_valgus.yaml").read_text()
# every number's default in the rules: the value the rules had before the helpers
DEFAULTS = {
    "input_number.telerisein_teler_heledus": 20,
    "input_number.telerisein_ooheledus": 5,
    "input_number.telerisein_pimeda_heledus": 30,
    "input_number.telerisein_tuhi_tuba_min": 30,
    "input_number.telerisein_ootuli_viide_min": 2,
    "input_number.telerisein_vaadatud_min": 30,
    "input_number.telerisein_pult_paus_min": 30,
    "input_number.telerisein_vaatamise_paus_min": 3,
}


def package_helpers(domain):
    """The helper ids of one `input_*` block of telerisein.yaml."""
    block = re.search(rf"^{domain}:\n((?:  .*\n|\n)+)", PACKAGE, re.MULTILINE).group(1)
    return {f"{domain}.{k}" for k in re.findall(r"^  (\w+):$", block, re.MULTILINE)}


def slug(alias):
    plain = unicodedata.normalize("NFKD", alias.lower()).encode("ascii", "ignore").decode()
    return "automation." + re.sub(r"[^a-z0-9]+", "_", plain).strip("_")


class Teler(unittest.TestCase):
    def test_four_columns_in_the_phones_order(self):
        self.assertEqual(
            layout(TELER),
            [
                ("F", ["chips-card"]),
                (1, ["Juhtimine", "tv-card", "Teleri valgus", "Seaded"]),
                (1, ["Täna", "usage-card", "Täna ajas", "usage-card"]),
                (2, ["Nädal", "days-card"]),
            ],
        )

    def test_entities_metadata_and_background(self):
        expected = {
            D.TV,
            D.TV_APP,
            D.TV_SESSIONS,
            D.TV_YESTERDAY,
            D.TV_LIGHT,
            D.TV_TONE,
            *{e for _, e, _, _ in D.TV_APPS},
            *{w["entity"] for w in D.tv_week["entities"]},
        }
        self.assertLessEqual(expected, ids(TELER))
        self.assertEqual(
            (TELER["title"], TELER["path"], TELER["icon"], TELER["max_columns"]),
            ("Teler", "teler", "mdi:television", 4),
        )
        self.assertEqual(TELER["background"], VIEW["background"])
        types = {c["type"] for s in TELER["sections"] for c in s["cards"]}
        self.assertTrue(all(t.startswith("custom:khe-") for t in types))
        (chips,) = cards_of(TELER, "chips-card")
        self.assertNotIn("status", chips)

    def test_actions_confirmations_and_profiles(self):
        (tv,) = cards_of(TELER, "tv-card")
        b = tv["buttons"]
        self.assertEqual(b["power_off"]["perform_action"], "media_player.turn_off")
        self.assertEqual(b["power_off"]["confirmation"], {"text": "Lülitad teleri välja?"})
        self.assertEqual(b["power_off"]["target"], {"entity_id": D.TV})
        self.assertEqual(
            b["power_on"],
            {
                "action": "perform-action",
                "perform_action": "media_player.turn_on",
                "target": {"entity_id": D.TV},
            },
        )
        self.assertEqual(b["remote"], {"action": "more-info", "entity": D.TV})
        self.assertNotIn("on", tv, "the English walk translates an `on` key")
        self.assertNotIn("off", tv)
        self.assertEqual(
            [(p["name"], p["lock"], p["tap_action"]) for p in tv["profiles"]],
            [
                (
                    "Profiil A",
                    True,
                    {
                        "action": "perform-action",
                        "perform_action": "script.teler_profiil_1",
                        "confirmation": {
                            "text": "Vahetad teleri profiilile Profiil A? PIN tuleb sisestada teleris."
                        },
                    },
                ),
                (
                    "Profiil B",
                    False,
                    {
                        "action": "perform-action",
                        "perform_action": "script.teler_profiil_2",
                        "confirmation": {"text": "Vahetad teleri profiilile Profiil B?"},
                    },
                ),
            ],
        )

    def test_names_and_colours_from_tv_apps(self):
        want = [(n, e, c) for n, e, _, c in D.TV_APPS]
        (tv,) = cards_of(TELER, "tv-card")
        self.assertEqual([(a["name"], a["color"]) for a in tv["apps"]], [(n, c) for n, _, c in want])
        today, sessions = cards_of(TELER, "usage-card")
        self.assertEqual((today["part"], sessions["part"]), ("today", "sessions"))
        for u in (today, sessions):
            self.assertEqual([(x["name"], x["entity"], x["color"]) for x in u["entities"]], want)
        self.assertEqual(today["compare"], {"entity": D.TV_YESTERDAY})
        self.assertEqual(sessions["sessions"], D.TV_SESSIONS)
        (days,) = cards_of(TELER, "days-card")
        self.assertEqual(days["days"], 7)
        (series,) = days["series"]
        stack = series["stack"]
        self.assertEqual(
            [(x["name"], x["statistic"], x["color"], x["today"]["entity"]) for x in stack],
            [(n, w["entity"], c, e) for (n, e, c), w in zip(want, D.tv_week["entities"], strict=True)],
        )

    def test_kodus_tv_tile_still_lands_here(self):
        tile = one_per_band(tiles_of(VIEW, D.TV))
        self.assertEqual(tile["history"]["view"], "/lovelace/" + TELER["path"])
        self.assertIn(TELER, OVERVIEW["views"])

    def test_without_profiles_no_profile_buttons(self):
        bare = D.teler(D.House({}, []))
        (tv,) = cards_of(bare, "tv-card")
        self.assertEqual(tv["profiles"], [])


class TelerSettings(unittest.TestCase):
    def test_the_teler_view_links_to_the_settings_subview(self):
        self.assertIn("/lovelace/teleri-valgus-seaded", links(TELER))
        self.assertEqual(
            (SETTINGS["title"], SETTINGS["path"], SETTINGS["subview"]),
            ("Teleri valguse seaded", "teleri-valgus-seaded", True),
        )
        self.assertEqual(
            [s["cards"][0]["heading"] for s in SETTINGS["sections"]],
            ["Reeglid", "Heledus ja toon", "Aeg"],
        )

    def test_the_view_names_exactly_the_packages_helpers_and_rules(self):
        named = {i for i in ids(SETTINGS) if not i.startswith("mdi:")}
        helpers = set().union(
            *(package_helpers(d) for d in ("input_number", "input_datetime", "input_select"))
        )
        self.assertEqual({e for e in named if not e.startswith("automation.")}, helpers)
        self.assertEqual(
            {e for e in named if e.startswith("automation.")}, {e for e, _, _ in D.TV_RULES}
        )
        self.assertEqual(set(DEFAULTS), package_helpers("input_number"))

    def test_rule_ids_are_the_aliases_slugs(self):
        aliases = re.findall(r'alias: "(Telerisein: [^"]+)"', PACKAGE)
        self.assertEqual([slug(a) for a in aliases], [e for e, _, _ in D.TV_RULES])
        self.assertEqual(aliases, [a for _, a, _ in D.TV_RULES])

    def test_numbers_are_numeric_inputs_with_a_step(self):
        for c in walk(SETTINGS):
            if c.get("entity", "").startswith("input_number."):
                self.assertEqual(c["features"], [{"type": "numeric-input", "style": "buttons"}])

    def test_every_rule_reads_its_helper_with_the_old_value_as_default(self):
        for helper, default in DEFAULTS.items():
            reads = re.findall(rf"states\('{helper}'\) \| int\((\d+)\)", PACKAGE)
            self.assertTrue(reads, helper)
            self.assertEqual({int(r) for r in reads}, {default}, helper)
        # no number is left in a rule: only helpers, defaults and the tone map
        rules = PACKAGE.split("\ninput_number:", 1)[0]
        self.assertNotRegex(rules, r"brightness_pct: \d")
        self.assertNotRegex(rules, r"timedelta\(minutes=\d")
        self.assertNotRegex(rules, r"<=? \d|>=? \d|\"\d\d:\d\d:\d\d\"")

    def test_the_tone_options_and_kelvins_are_the_lights(self):
        block = PACKAGE.split("\ninput_select:", 1)[1]
        options = re.findall(r"^      - (\S+)$", block, re.MULTILINE)
        self.assertEqual(options, D.TV_TONES)
        pair = r"\{('Hubane'[^}]*)\}"
        ours = re.findall(pair, PACKAGE)
        theirs = re.findall(pair, LIGHT_PACKAGE)
        self.assertEqual(len(set(ours)), 1)
        self.assertEqual(set(ours), set(theirs))
        kelvins = dict(re.findall(r"'(\w+)': (\d+)", ours[0]))
        self.assertEqual(list(kelvins), D.TV_TONES)


if __name__ == "__main__":
    unittest.main()
