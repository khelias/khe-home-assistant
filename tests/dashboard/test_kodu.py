"""Tests of the A3 front page (Kodu: entities, actions, sheets and responsive layouts)."""

import json
import re
import unittest

from helpers import (
    HOUSE,
    MODEL,
    PEOPLE,
    ROOT,
    card_actions,
    ids,
    links,
    narrow_matches,
    one_per_band,
    screens,
    tiles_of,
    unscreened,
    walk,
    width_matches,
    without_sheets,
)

import dashboard as D

CONFIG = D.build(HOUSE, PEOPLE, MODEL)
VIEW = CONFIG["views"][0]


class FirstPage(unittest.TestCase):
    def test_required_entities_are_on_the_page(self):
        on_page = ids(without_sheets(VIEW))
        expected = {
            D.OUTDOOR,
            D.PRICE_LEVEL,
            D.FORECAST,
            D.WASH,
            D.SAUNA,
            D.TOMORROW,
            D.TOMORROW_READY,
            D.STALE,
            D.TODAY,
            D.YESTERDAY,
            D.MONTH,
            D.ROOF,
            D.PERGOLA_LIGHT,
            D.TV_LIGHT,
            D.TV_TONE,
            D.MODE,
            D.MODE_LABEL,
            D.DHW,
            D.TV,
            D.TV_APP,
            D.LEAVING,
            D.HEATING,
            D.HUMIDITY,
            D.SUPPLY,
            D.EXTRACT,
            D.WAN,
            D.NVR,
            *[e for e, _ in D.ALARMS],
            *[e for e, _ in D.FAULTS],
            *[e for e, _ in D.NET],
            *[e for e, _ in PEOPLE],
        }
        self.assertLessEqual(expected, on_page)

    def test_every_figure_of_use_opens_its_period_on_energia(self):
        cards = [d for d in walk(VIEW) if d.get("usage")]
        self.assertTrue(cards)
        for price in cards:
            self.assertEqual(price["usage_path"], "/lovelace/energia")
            self.assertEqual(
                [(u["entity"], u["period"]) for u in price["usage"]],
                [
                    (D.TODAY, {"kind": "day"}),
                    (D.YESTERDAY, {"kind": "day", "back": 1}),
                    (D.MONTH, {"kind": "month"}),
                ],
            )

    def test_cards_are_the_repos_own(self):
        types = {c["type"] for s in VIEW["sections"] for c in s["cards"]}
        self.assertLessEqual(
            types, {"custom:house3d-card"} | {t for t in types if t.startswith("custom:khe-")}
        )
        self.assertIn("custom:house3d-card", types)


class Actions(unittest.TestCase):
    def test_confirmed_actions_cover_vent_modes_boost_and_tv_off(self):
        confirmed = {
            (card.get("entity"), act.get("perform_action"), act["confirmation"]["text"])
            for card in walk(VIEW)
            for act in card_actions(card)
            if "confirmation" in act
        }
        self.assertEqual(
            confirmed,
            {
                (D.MODE, "select.select_option", "Ventilatsioon režiimile Tavaline?"),
                (D.MODE, "select.select_option", "Ventilatsioon režiimile Köök?"),
                (D.MODE, "select.select_option", "Ventilatsioon režiimile Boost?"),
                (
                    D.DHW,
                    "water_heater.set_operation_mode",
                    "Lõpetad boileri kiirsoojenduse? Vesi soojeneb edasi tavarežiimis.",
                ),
                (
                    D.DHW,
                    "water_heater.set_operation_mode",
                    "Boileri kiirsoojendus (Daikin Powerful) sisse? Lõpeb ise, kui vesi on soe.",
                ),
                (D.TV, "media_player.turn_off", "Lülitad teleri välja?"),
            },
        )

    def test_view_links_reach_primary_views(self):
        self.assertLessEqual(
            {
                "/lovelace/energia",
                "/lovelace/soojuspump",
                "/lovelace/ventilatsioon",
                "/lovelace/pergola",
                "/lovelace/teler",
                "/lovelace/susteem",
            },
            links(VIEW),
        )

    def test_the_roof_and_the_light_controls(self):
        roof = one_per_band(
            [c for c in walk(VIEW) if c.get("entity") == D.ROOF and "buttons" in c]
        )
        self.assertEqual(
            [b["tap_action"]["perform_action"] for b in roof["buttons"]],
            ["cover.open_cover", "cover.close_cover"],
        )
        light = one_per_band([c for c in walk(VIEW) if c.get("entity") == D.PERGOLA_LIGHT])
        self.assertEqual(light["icon_tap_action"], {"action": "toggle"})
        self.assertIn("slider", light)

    def test_the_tv_light_leads_the_controls_and_sets_the_same_tones_as_its_select(self):
        lights = tiles_of(VIEW, D.TV_LIGHT)
        light = one_per_band(lights)
        controls, left = [s for s in VIEW["sections"] if any(c in s["cards"] for c in lights)]
        self.assertEqual(controls["cards"].index(lights[0]), 1, "first under the heading")
        self.assertEqual(left["cards"].index(lights[1]), 0, "first in MIDDLE's left column")
        self.assertEqual(light["icon_tap_action"], {"action": "toggle"})
        self.assertIn("slider", light)
        self.assertEqual(light["modes_entity"], D.TV_TONE)
        names = [m["option"] for m in light["modes"]]
        yaml = (ROOT / "config/packages/teleri_valgus.yaml").read_text()
        (options,) = re.findall(r"^\s+options: .*$", yaml, re.MULTILINE)
        self.assertEqual(re.findall(r"'(\w+)'", options), names)
        remote = (ROOT / "config/packages/telerisein_pult.yaml").read_text()
        (steps,) = re.findall(r"set tones = \[([\d, ]+)\]", remote)
        tones = list(zip(names, steps.split(", "), strict=True))
        pairs = re.findall(r"'(\w+)': (\d+)", yaml)
        self.assertEqual(pairs, tones * 2, "the state's and the action's map")
        self.assertEqual(light["history"]["view"], "/lovelace/teler")

    def test_every_sheet_names_its_source(self):
        for c in walk(VIEW):
            h = c.get("history")
            if isinstance(h, dict) and "type" in c:
                with self.subTest(card=c.get("name") or c["type"]):
                    self.assertIn(h["source"], ("statistics", "history"))
                    if h["source"] == "statistics":
                        self.assertIn(h["type"], ("mean", "change"))


class Layout(unittest.TestCase):
    def test_without_inputs_it_builds_without_the_hero(self):
        config = D.build({}, [], None)
        (view,) = config["views"]
        self.assertEqual(len(view["sections"]), 4)
        types = [c["type"] for s in view["sections"] for c in s["cards"]]
        self.assertNotIn("custom:house3d-card", types)
        self.assertIn("custom:khe-chips-card", types)
        self.assertEqual(view["sections"][0]["column_span"], view["max_columns"])
        self.assertTrue(all("row_span" not in sec for sec in view["sections"]))
        self.assertEqual(
            [sec["column_span"] for sec in view["sections"][1:]], [1, 1, 1], "no span of two"
        )
        queries = {q for s in view["sections"] for c in s["cards"] for q in screens(c)}
        self.assertFalse(
            queries & {D.FOUR, D.BELOW_FOUR, D.THREE, D.NOT_THREE, D.MIDDLE, D.NOT_MIDDLE}
        )
        for c in view["sections"][2]["cards"]:
            self.assertEqual(screens(c), [], "its controls at every width")

    def test_the_sections_and_their_spans(self):
        self.assertEqual(VIEW["max_columns"], 4)
        spans = [(s["column_span"], s.get("row_span", 1)) for s in VIEW["sections"]]
        self.assertEqual(
            spans,
            [(1, 2), (2, 3), (2, 1), (1, 2), (1, 1), (2, 1), (1, 1), (1, 1), (2, 1)]
            + [(1, 1), (2, 1), (1, 1)],
        )
        headings = [s["cards"][0].get("heading") for s in VIEW["sections"]]
        self.assertEqual(
            headings[3:9],
            ["Elekter", "Elekter", "Kliima", "Juhtimine", "Kliima", "Kliima"],
        )
        self.assertFalse(
            [c for s in VIEW["sections"][9:] for c in s["cards"] if "heading" in c],
            "MIDDLE has no headings",
        )
        self.assertIn("var(--primary-background-color)", VIEW["background"])

    def test_each_doubled_section_belongs_to_one_layout(self):
        (below, half, three, elekter, elekter3, climate3, controls, climate, climate4) = VIEW[
            "sections"
        ][:9]
        left, middle, right = VIEW["sections"][9:]
        layouts = (
            ([below, climate], [D.BELOW_FOUR, D.NOT_THREE, D.NOT_MIDDLE]),
            ([half, climate4], [D.FOUR]),
            ([three, elekter3, climate3], [D.THREE]),
            ([elekter], [D.NOT_THREE, D.NOT_MIDDLE]),
            ([controls], [D.NOT_MIDDLE]),
            ([left, middle, right], [D.MIDDLE]),
        )
        for secs, queries in layouts:
            for sec in secs:
                for c in sec["cards"]:
                    self.assertEqual(
                        [q for q in screens(c) if q not in (D.WIDE, D.NARROW)], queries, c["type"]
                    )
        for a, b in ((climate, climate4), (climate, climate3), (elekter, elekter3)):
            self.assertEqual(
                [unscreened(c) for c in a["cards"]], [unscreened(c) for c in b["cards"]]
            )
        plain = [unscreened(c) for c in controls["cards"][1:]]
        self.assertCountEqual([unscreened(c) for c in left["cards"]], plain)
        self.assertEqual(
            [unscreened(c) for c in right["cards"]],
            [unscreened(elekter["cards"][1])] + [unscreened(c) for c in climate["cards"][1:]],
        )

    def test_every_width_shows_one_hero_and_each_value_and_control_once(self):
        def shown(width):
            return [
                c
                for s in VIEW["sections"]
                for c in s["cards"]
                if all(width_matches(q, width) for q in screens(c))
            ]

        for width in (375, 1000, 1400, 1440, 1480, 1715, 1716, 1720):
            with self.subTest(width=width):
                cards = shown(width)
                kinds = [c["type"] for c in cards]
                for kind in ("house3d-card", "khe-price-card", "khe-status-card"):
                    self.assertEqual(kinds.count("custom:" + kind), 1, kind)
                tiles = [c["entity"] for c in cards if c["type"] == "custom:khe-tile-card"]
                named = [(c["entity"], c["name"]) for c in cards if "entity" in c]
                self.assertEqual(len(named), len(set(named)), "no tile twice")
                for e in (D.ROOF, D.PERGOLA_LIGHT, D.TV_LIGHT, D.MODE, D.TV, D.LEAVING, D.SUPPLY):
                    self.assertIn(e, tiles)
                (hero,) = [c for c in cards if c["type"] == "custom:house3d-card"]
                chips = [c for c in cards if c["type"] == "custom:khe-chips-card"]
                if 1440 <= width < 1716:
                    self.assertEqual(hero["overlay"]["part"], "compact")
                    self.assertEqual((chips, [c for c in cards if "heading" in c]), ([], []))
                else:
                    self.assertNotIn("overlay", hero)
                    self.assertTrue(chips)

    def test_one_3d_card_per_layout(self):
        heroes = [c for c in walk(VIEW) if c.get("type") == "custom:house3d-card"]
        self.assertEqual(len(heroes), 4)
        below, four, three, middle = heroes
        self.assertIs(below["stretch"], True)
        self.assertEqual(four["stretch"], "beside")
        self.assertIs(three["stretch"], True)
        self.assertIs(middle["stretch"], True)
        self.assertEqual(below["height"], D.HERO_HEIGHT)
        self.assertEqual(below["model"], MODEL)
        self.assertEqual(below["weather"], D.WEATHER)
        for other in (four, three, middle):
            self.assertEqual(
                {k: v for k, v in below.items() if k not in ("stretch", "visibility")},
                {k: v for k, v in other.items() if k not in ("stretch", "visibility", "overlay", "home_margin")},
            )
        chips = VIEW["sections"][0]["cards"][-1]
        plain = {k: v for k, v in chips.items() if k != "visibility"}
        self.assertEqual(middle["overlay"], {**plain, "part": "compact"})
        self.assertEqual(middle["home_margin"], 0.04)
        self.assertTrue(all("home_margin" not in h for h in (four, three)))

    def test_on_three_columns_the_title_is_over_the_hero_and_the_chips_under_it(self):
        title, hero, chips = VIEW["sections"][2]["cards"]
        self.assertEqual(
            (title["part"], hero["type"], chips["part"]), ("title", "custom:house3d-card", "chips")
        )

    def test_below_four_the_first_section_puts_the_title_over_the_hero_on_wide_screens(self):
        title, hero, chips, narrow = VIEW["sections"][0]["cards"]
        self.assertEqual((title["part"], chips["part"]), ("title", "chips"))
        self.assertNotIn("part", narrow)
        below = [D.BELOW_FOUR, D.NOT_THREE, D.NOT_MIDDLE]
        self.assertEqual(screens(title), [D.WIDE, *below])
        self.assertEqual(screens(chips), [D.WIDE, *below])
        self.assertEqual(screens(narrow), [D.NARROW, *below])
        self.assertEqual(screens(hero), below)
        strip = lambda c: {k: v for k, v in c.items() if k not in ("part", "visibility")}
        self.assertEqual(strip(title), strip(narrow))
        self.assertEqual(strip(chips), strip(narrow))

    def test_from_four_the_left_half_holds_the_title_the_hero_and_the_chips(self):
        title, hero, chips = VIEW["sections"][1]["cards"]
        self.assertEqual(
            (title["part"], hero["type"], chips["part"]), ("title", "custom:house3d-card", "chips")
        )
        for c in (title, hero, chips):
            self.assertEqual(screens(c), [D.FOUR])

    def test_the_phone_sees_the_same_sections_and_cards_as_without_hero(self):
        def phone(c):
            return all(narrow_matches(q) for q in screens(c))

        shown = [[unscreened(c) for c in s["cards"] if phone(c)] for s in VIEW["sections"]]
        shown = [cards for cards in shown if cards]
        hero, narrow = shown[0]
        self.assertEqual(hero["type"], "custom:house3d-card")
        self.assertEqual(narrow["type"], "custom:khe-chips-card")
        self.assertNotIn("part", narrow)
        plain = D.build(HOUSE, PEOPLE, None)["views"][0]["sections"]
        self.assertEqual(shown[1:], [[unscreened(c) for c in s["cards"]] for s in plain[1:]])

    def test_pictures_go_into_the_tablet_hero_alone(self):
        pictures = {"pictures": {"dir": "house3d", "files": ["parked-overcast-10.jpg"]}}
        view = D.build(HOUSE, PEOPLE, MODEL, pictures)["views"][0]
        heroes = [c for c in walk(view) if c.get("type") == "custom:house3d-card"]
        middle = [c for c in heroes if D.MIDDLE in screens(c)]
        self.assertEqual(len(middle), 1)
        self.assertEqual({k: middle[0][k] for k in pictures}, pictures)
        self.assertFalse([c for c in heroes if c not in middle and "pictures" in c])
        self.assertNotIn("pictures", json.dumps(VIEW), "none without pictures")

    def test_a_fresh_copy_every_call(self):
        first = D.build(HOUSE, PEOPLE, MODEL)
        first["views"][0]["sections"].clear()
        self.assertTrue(D.build(HOUSE, PEOPLE, MODEL)["views"][0]["sections"])


if __name__ == "__main__":
    unittest.main()
