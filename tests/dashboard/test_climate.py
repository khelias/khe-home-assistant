"""Tests of the A3 climate views: Soojuspump (ADR-011), Ventilatsioon and Pergola (ADR-014)."""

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
    layout,
    links,
    one_per_band,
    tiles_of,
    walk,
    without_sheets,
)

import dashboard as D
from dashboard.primitives import tile, vent_modes, wide

VIEW = D.build(HOUSE, PEOPLE, MODEL)["views"][0]
SOOJUSPUMP = D.soojuspump()
VENTILATSIOON = D.ventilatsioon()
PERGOLA = D.pergola()


def vent_tiles(node):
    return [c for c in walk(node) if c.get("entity") == D.MODE and c.get("modes")]


def after_the_span(view):
    """The view's cards that follow the span card, in order: kind, title, statistics, since."""
    cards = [c for s in view["sections"] for c in s["cards"]]
    at = [c["type"] for c in cards].index("custom:khe-span-card")
    rows = []
    for c in cards[at + 1 :]:
        since = c.get("since")
        if c["type"] == "custom:khe-trend-card":
            series = [s["statistic"] for s in c["series"]]
            rows.append(("trend", c["title"], series, since))
        elif c["type"] == "custom:khe-payback-card":
            rows.append(("payback", None, [c["recovered"], c["used"], c["heater"]], since))
        elif c["type"] == "custom:khe-period-card":
            rows.append(("period", None, [c["part"]["statistic"]], since["kwh"]))
    return rows


class Soojuspump(unittest.TestCase):
    def test_four_columns_in_the_phones_order(self):
        self.assertEqual(
            layout(SOOJUSPUMP),
            [
                ("F", ["chips-card"]),
                (1, ["Küte", "reading-card"]),
                (1, ["Soe vesi", "reading-card", "Kiirsoojendus sees", "Kiirsoojendus"]),
                (2, ["Hinnajuhtimine", "Küte hinna järgi", "Boiler hinna järgi", "Seaded"]),
                ("F", ["span-card"]),
                (1, ["Toas", "trend-card"]),
                (1, ["Küttevesi ja väljas", "trend-card"]),
                (1, ["Boileri vesi", "trend-card"]),
                (1, ["Boileri elekter", "period-card"]),
            ],
        )

    def test_entities_links_and_metadata(self):
        expected = {
            D.HEATING,
            D.HEATING_FAULT,
            D.TANK_FAULT,
            D.PANEL_TEMP,
            D.HEATING_WATER,
            D.PUMP_OUTDOOR,
            D.SHIFT_BASE,
            D.BOILER_TEMP,
            D.DHW,
            D.BOILER_MONTH,
            D.SHADOW_OFFSET,
            D.HEAT_AUTO,
            D.SHADOW_DHW,
            D.DHW_AUTO,
            D.DHW_RULE,
        }
        self.assertLessEqual(expected, ids(without_sheets(SOOJUSPUMP)))
        self.assertLessEqual(
            {"/lovelace/soojuspump-seaded", "/lovelace/energia"}, links(SOOJUSPUMP)
        )
        self.assertEqual(
            (
                SOOJUSPUMP["title"],
                SOOJUSPUMP["path"],
                SOOJUSPUMP["icon"],
                SOOJUSPUMP["max_columns"],
            ),
            ("Soojuspump", "soojuspump", "mdi:heat-pump", 4),
        )
        self.assertEqual(SOOJUSPUMP["background"], VIEW["background"])
        types = {c["type"] for s in SOOJUSPUMP["sections"] for c in s["cards"]}
        self.assertTrue(all(t.startswith("custom:khe-") for t in types))
        self.assertIn("custom:khe-reading-card", types)

    def test_boost_confirmations_and_widths(self):
        confirmed = [
            act["confirmation"]["text"]
            for card in walk(SOOJUSPUMP)
            for act in card_actions(card)
            if "confirmation" in act
        ]
        self.assertEqual(len(confirmed), 2)

        def boosts(node):
            return [c for c in walk(node) if c.get("entity") == D.DHW and "icon_tap_action" in c]

        self.assertEqual(len(boosts(SOOJUSPUMP)), 2)
        self.assertTrue(all(c["grid_options"] == {"columns": 12} for c in boosts(SOOJUSPUMP)))
        self.assertTrue(all(c["grid_options"] == {"columns": 6} for c in boosts(VIEW)))
        self.assertTrue(all(isinstance(c["state_text"], str) for c in boosts(SOOJUSPUMP)))

    def test_the_stepper_is_the_shift_and_the_floor_is_the_boilers(self):
        readings = [c for c in walk(SOOJUSPUMP) if c.get("type") == "custom:khe-reading-card"]
        self.assertEqual([c["stepper"]["entity"] for c in readings if "stepper" in c], [D.SHIFT_BASE])
        floors = [c["note"]["target"]["floor"] for c in readings if "note" in c]
        self.assertEqual(floors, [D.DHW_FLOOR])

    def test_the_trends_and_the_boilers_electricity_follow_the_span_card(self):
        self.assertEqual(
            after_the_span(SOOJUSPUMP),
            [
                ("trend", "Toas", [D.PANEL_TEMP], D.SINCE["readings"]),
                (
                    "trend",
                    "Küttevesi ja väljas",
                    [D.HEATING_WATER, D.PUMP_OUTDOOR],
                    D.SINCE["heating"],
                ),
                ("trend", "Boileri vesi", [D.BOILER_TEMP], D.SINCE["readings"]),
                ("period", None, [D.BOILER_MONTH], D.SINCE["parts"]),
            ],
        )
        (part,) = [c for c in walk(SOOJUSPUMP) if c.get("type") == "custom:khe-period-card"]

    def test_nothing_on_the_page_reads_the_old_statistics(self):
        for view in (SOOJUSPUMP, VENTILATSIOON):
            types = {c.get("type") for c in walk(view)}
            self.assertNotIn("custom:khe-days-card", types)
            self.assertFalse([c for c in walk(view) if "line" in c])
        self.assertNotIn(D.LEAVING, ids(SOOJUSPUMP))

    def test_the_pumps_temperatures_are_the_template_twins(self):
        yaml = (ROOT / "config/packages/daikin.yaml").read_text()
        names = re.findall(r'name: "([^"]+)"', yaml)
        slug = {re.sub(r"[^a-z0-9]+", "_", n.lower().replace("ä", "a")) for n in names}
        for entity in (D.HEATING_WATER, D.PUMP_OUTDOOR):
            self.assertIn(entity.split(".")[1], slug)

    def test_every_sheet_names_its_source(self):
        for c in walk(SOOJUSPUMP):
            h = c.get("history")
            if isinstance(h, dict):
                with self.subTest(card=c.get("name")):
                    self.assertIn(h["source"], ("statistics", "history"))

    def test_price_control_tiles_match_heating_price_package(self):
        (heat, dhw) = [c for c in walk(SOOJUSPUMP) if c.get("switch")]
        self.assertEqual(heat["entity"], D.HEAT_AUTO)
        self.assertEqual(
            heat["state_text"],
            [
                {"entity": D.SHADOW_OFFSET, "label": "Nihe"},
                {"entity": D.SHADOW_OFFSET, "attribute": "pohjus"},
            ],
        )
        self.assertEqual(heat["history"]["entity"], D.SHADOW_OFFSET)
        self.assertEqual(dhw["entity"], D.DHW_AUTO)
        self.assertEqual(dhw["history"]["entity"], D.SHADOW_DHW)
        yaml = (ROOT / "config/packages/heating_price.yaml").read_text()
        for entity in (D.HEAT_AUTO, D.SHIFT_BASE, D.PRICE_STEP):
            self.assertIn(f"  {entity.split('.')[1]}:\n", yaml)
        aliases = re.findall(r'alias: "(Boiler: [^"]+)"', yaml)
        slug = {re.sub(r"[^a-z0-9]+", "_", a.lower()).strip("_") for a in aliases}
        self.assertIn(D.DHW_RULE.split(".")[1], slug)

    def test_the_tank_restore_is_repeated(self):
        """In performance, offline or in the legionella cycle the tank takes no target, so the
        rule to 55 °C starts whatever the tank's state is and writes until the tank reports it."""
        yaml = (ROOT / "config/packages/heating_price.yaml").read_text()
        rule = yaml.split("id: khe_dhw_price_restore", 1)[1]
        before, actions = rule.split("    actions:\n", 1)
        self.assertNotIn(D.DHW, before)
        loop, until = actions.split("until:", 1)
        self.assertIn("- repeat:", loop)
        self.assertIn("continue_on_error: true", loop)
        self.assertIn("55 <= cur | float < 60", until)
        self.assertIn(f"is_state('{D.DHW}', 'off')", until)
        # past the legionella cycle, which takes over an hour
        seconds = int(re.search(r'delay: "00:00:(\d+)"', loop).group(1))
        tries = int(re.search(r"repeat\.index >= (\d+)", until).group(1))
        self.assertGreaterEqual(seconds * tries, 2 * 3600)


class Ventilatsioon(unittest.TestCase):
    def test_four_columns_in_the_phones_order(self):
        self.assertEqual(
            layout(VENTILATSIOON),
            [
                ("F", ["chips-card"]),
                (2, ["Juhtimine", "Ventilatsioon", "Aktiivsed alarmid", "Seaded"]),
                (1, ["Toaõhk", "reading-card"]),
                (1, ["Seade", "reading-card"]),
                ("F", ["span-card"]),
                (1, ["Niiskus", "trend-card"]),
                (1, ["Õhk", "trend-card"]),
                (1, ["Kas tasub end ära", "payback-card"]),
                (1, ["Filter", "trend-card"]),
            ],
        )

    def test_entities_links_and_metadata(self):
        expected = {
            D.VENT_POWER,
            D.VENT_FAULT,
            D.VENT_WARNING,
            D.FLOW_DOWN,
            D.MODE,
            D.MODE_LABEL,
            D.ECO,
            D.HUMIDITY,
            D.SUPPLY,
            D.EXTRACT,
            D.OUTDOOR,
            D.EFFICIENCY,
            D.FILTER,
            D.RECOVERY,
            D.VENT_POWER_USE,
            D.EXCHANGER,
            D.RECOVERED,
            D.VENT_MONTH,
            D.HEATER_MONTH,
            D.ACTIVE_ALARMS,
        }
        self.assertLessEqual(expected, ids(without_sheets(VENTILATSIOON)))
        self.assertIn("/lovelace/komfovent-seaded", links(VENTILATSIOON))
        self.assertEqual(
            (
                VENTILATSIOON["title"],
                VENTILATSIOON["path"],
                VENTILATSIOON["icon"],
                VENTILATSIOON["max_columns"],
            ),
            ("Ventilatsioon", "ventilatsioon", "mdi:fan", 4),
        )
        self.assertEqual(VENTILATSIOON["background"], VIEW["background"])
        types = {c["type"] for s in VENTILATSIOON["sections"] for c in s["cards"]}
        self.assertTrue(all(t.startswith("custom:khe-") for t in types))
        self.assertLessEqual({"custom:khe-reading-card", "custom:khe-payback-card"}, types)

    def test_mode_confirmations_and_tile_layout(self):
        confirmed = [
            act["confirmation"]["text"]
            for card in walk(VENTILATSIOON)
            for act in card_actions(card)
            if "confirmation" in act
        ]
        self.assertEqual(len(confirmed), 3)
        (here,) = vent_tiles(VENTILATSIOON)
        kodu = one_per_band(vent_tiles(VIEW))
        self.assertEqual(
            here["state_text"], [{"entity": D.MODE_LABEL}, {"entity": D.ECO, "label": "ECO"}]
        )
        self.assertNotIn("view", here["history"])
        self.assertEqual(kodu["history"]["view"], "/lovelace/ventilatsioon")
        self.assertEqual(here["grid_options"], {"columns": "full"})
        self.assertEqual(
            {**here, "state_text": kodu["state_text"], "grid_options": kodu["grid_options"]},
            {**kodu, "history": here["history"]},
        )

    def test_kodus_tile_matches_spec(self):
        ms = vent_modes()
        expected = wide(
            tile(
                D.MODE,
                "Ventilatsioon",
                icon="vent",
                color="blue",
                active=["*"],
                state_text=[{"entity": D.MODE_LABEL}],
                modes=ms,
                history={
                    **D.ONOFF,
                    "active": [m["option"] for m in ms if m["option"] != "normal"],
                    "view": "/lovelace/ventilatsioon",
                },
            )
        )
        self.assertEqual(json.dumps(one_per_band(vent_tiles(VIEW))), json.dumps(expected))

    def test_flow_down_is_a_note_not_a_fault(self):
        (chips,) = [c for c in walk(VENTILATSIOON) if c.get("type") == "custom:khe-chips-card"]
        self.assertEqual([f["entity"] for f in chips["faults"]], [D.VENT_FAULT, D.VENT_WARNING])
        self.assertEqual([n["entity"] for n in chips["notes"]], [D.FLOW_DOWN])
        self.assertEqual(chips["status"]["entity"], D.VENT_POWER)

    def test_the_trends_and_the_payback_follow_the_span_card(self):
        since = D.SINCE["readings"]
        self.assertEqual(
            after_the_span(VENTILATSIOON),
            [
                ("trend", "Niiskus", [D.HUMIDITY], since),
                ("trend", "Õhk", [D.SUPPLY, D.EXTRACT, D.OUTDOOR], since),
                ("payback", None, [D.RECOVERED, D.VENT_MONTH, D.HEATER_MONTH], D.SINCE["parts"]),
                ("trend", "Filter", [D.FILTER], since),
            ],
        )

    def test_the_alarms_tile_shows_only_with_alarms(self):
        (t,) = [
            c for c in walk(VENTILATSIOON) if c.get("entity") == D.ACTIVE_ALARMS and "type" in c
        ]
        self.assertEqual(
            t["visibility"], [{"condition": "state", "entity": D.ACTIVE_ALARMS, "state_not": ""}]
        )

    def test_every_sheet_names_its_source(self):
        for c in walk(VENTILATSIOON):
            h = c.get("history")
            if isinstance(h, dict):
                with self.subTest(card=c.get("name")):
                    self.assertIn(h["source"], ("statistics", "history"))


class Pergola(unittest.TestCase):
    def test_four_columns_in_the_phones_order(self):
        self.assertEqual(
            layout(PERGOLA),
            [
                ("F", ["chips-card"]),
                (1, ["Juhtimine", "Katus", "Valgus"]),
                (2, ["Ilm", "forecast-card"]),
                (1, ["Mida see ise teeb", "Vihm sulgeb katuse", "Õhtune valgus", "Seaded"]),
            ],
        )

    def test_entities_links_and_metadata(self):
        expected = {
            D.ROOF,
            D.PERGOLA_LIGHT,
            D.TONE,
            D.WEATHER,
            D.RAIN_NOW,
            D.RAIN_2H,
            D.OUTDOOR,
            D.ROOF_AUTO,
            D.LIGHT_AUTO,
            D.RAIN_RULE,
            D.SUNSET_RULE,
            D.LIGHT_OFF,
        }
        self.assertLessEqual(expected, ids(without_sheets(PERGOLA)))
        self.assertIn("/lovelace/pergola-seaded", links(PERGOLA))
        self.assertEqual(
            (PERGOLA["title"], PERGOLA["path"], PERGOLA["icon"], PERGOLA["max_columns"]),
            ("Pergola", "pergola", "mdi:awning-outline", 4),
        )
        self.assertEqual(PERGOLA["background"], VIEW["background"])

    def test_forecast_and_status(self):
        types = {c["type"] for s in PERGOLA["sections"] for c in s["cards"]}
        self.assertTrue(all(t.startswith("custom:khe-") for t in types))
        (fc,) = [c for c in walk(PERGOLA) if c.get("type") == "custom:khe-forecast-card"]
        self.assertEqual(fc["entity"], D.WEATHER)
        self.assertEqual([x["entity"] for x in fc["cells"]], [D.RAIN_NOW, D.RAIN_2H, D.OUTDOOR])
        for x in fc["cells"]:
            self.assertEqual(x["history"], D.MEAN)
        (chips,) = [c for c in walk(PERGOLA) if c.get("type") == "custom:khe-chips-card"]
        self.assertEqual(
            chips["status"], {"entity": D.RAIN_NOW, "above": 0, "on": "Sajab", "ok": "Kuiv"}
        )

    def test_roof_commands_and_tone_options_match_package(self):
        (roof,) = tiles_of(PERGOLA, D.ROOF)
        self.assertEqual(
            [(m["name"], m["tap_action"]["perform_action"]) for m in roof["modes"]],
            [
                ("Ava", "cover.open_cover"),
                ("Stopp", "cover.stop_cover"),
                ("Sulge", "cover.close_cover"),
            ],
        )
        for m in roof["modes"]:
            self.assertEqual(m["tap_action"]["target"], {"entity_id": D.ROOF})
            self.assertNotIn("option", m)
        self.assertNotIn("history", roof)

        (light,) = tiles_of(PERGOLA, D.PERGOLA_LIGHT)
        self.assertEqual(light["modes_entity"], D.TONE)
        yaml = (ROOT / "config/packages/pergola.yaml").read_text()
        block = yaml.split(D.TONE.split(".")[1] + ":", 1)[1].split("options:", 1)[1]
        options = re.findall(r"^\s+- (\S+)$", block.split("\n\n", 1)[0], re.MULTILINE)
        self.assertEqual([m["option"] for m in light["modes"]], options)
        self.assertEqual(light["slider"], {"attribute": "brightness"})

    def test_light_sheet_and_off_time(self):
        (here,) = tiles_of(PERGOLA, D.PERGOLA_LIGHT)
        kodu = one_per_band(tiles_of(VIEW, D.PERGOLA_LIGHT))
        self.assertEqual(here["history"], D.ONOFF)
        self.assertEqual(kodu["history"]["view"], "/lovelace/pergola")
        (part,) = here["state_text"]
        self.assertEqual((part["entity"], part["format"]), (D.LIGHT_OFF, "when"))
        self.assertEqual(part["if"], [{"state": "on"}, {"entity": D.LIGHT_AUTO, "state": "on"}])

    def test_rules_match_package_automations(self):
        rules = [c for c in walk(PERGOLA) if c.get("switch")]
        self.assertEqual([c["entity"] for c in rules], [D.ROOF_AUTO, D.LIGHT_AUTO])
        self.assertEqual(
            [[(p["entity"], p.get("attribute")) for p in c["state_text"]] for c in rules],
            [
                [(D.RAIN_RULE, "last_triggered")],
                [(D.SUNSET_RULE, "last_triggered"), (D.LIGHT_OFF, None)],
            ],
        )
        for c in rules:
            for p in c["state_text"]:
                self.assertEqual(p["if"], [{"state": "on"}])
        yaml = (ROOT / "config/packages/pergola.yaml").read_text()
        aliases = re.findall(r'alias: "(Pergola: [^"]+)"', yaml)
        slug = {re.sub(r"[^a-z0-9]+", "_", a.lower().replace("õ", "o")).strip("_") for a in aliases}
        for e in (D.RAIN_RULE, D.SUNSET_RULE):
            self.assertIn(e.split(".")[1], slug)

    def test_the_rain_rule_knows_which_half_is_offline(self):
        """A close sent to an unavailable cover is lost without an error: the rule asks each half
        of the roof, says "suleti" only when none is offline, and runs again on its return."""
        yaml = (ROOT / "config/packages/pergola.yaml").read_text()
        rule = yaml.split("id: pergola_rain_closes_roof", 1)[1].split("- alias:", 1)[0]
        halves = re.findall(r"- (cover\.\w+)", yaml.split("\ncover:\n", 1)[1])
        self.assertEqual(len(halves), 2)
        triggers, rest = rule.split("conditions:", 1)
        back = next(t for t in triggers.split("- trigger: ") if "pergola_parem" in t)
        self.assertIn('from: "unavailable"', back)
        self.assertEqual(re.findall(r"- (cover\.\w+)", back), halves)
        # a return closes only after a missed close, which a restart does not forget
        self.assertIn("- trigger: homeassistant", triggers)
        self.assertIn("input_boolean.pergola_katus_sulgemata", rest.split("actions:", 1)[0])
        self.assertIn("  pergola_katus_sulgemata:\n", yaml)
        # both halves return together, so a second run must wait, not be dropped
        self.assertIn("mode: queued", triggers)
        asked = rest.split("puudu: >-", 1)[1].split("- action:", 1)[0]
        for h in halves:
            self.assertIn(f"'{h}'", asked)
        self.assertEqual(rule.count("katus suleti"), 1)
        self.assertRegex(rule, r"{% if not puudu -%}\s+katus suleti\.\s+{%- else -%}")

    def test_every_sheet_names_its_source(self):
        for c in walk(PERGOLA):
            h = c.get("history")
            if isinstance(h, dict):
                with self.subTest(card=c.get("name")):
                    self.assertIn(h["source"], ("statistics", "history"))


if __name__ == "__main__":
    unittest.main()
