"""Tests of the A3 Energia view (ADR-008, ADR-020)."""

import unittest
from datetime import date

from helpers import HOUSE, MODEL, PEOPLE, ids, layout, links, walk

import dashboard as D

VIEW = D.build(HOUSE, PEOPLE, MODEL)["views"][0]
ENERGIA = D.energia()


class Energia(unittest.TestCase):
    def test_four_columns_in_the_phones_order(self):
        self.assertEqual(
            layout(ENERGIA),
            [(1, ["month-card"]), (2, ["period-card"]), (1, ["split-card"])],
        )

    def test_entities_and_links_are_present(self):
        expected = {
            D.MONTH,
            D.TODAY,
            D.YESTERDAY,
            D.CONSUMPTION,
            D.COST,
            D.STALE,
            D.BOILER_MONTH,
            D.VENT_MONTH,
            D.HEATER_MONTH,
            D.PRICE_STAT,
        }
        self.assertLessEqual(expected, ids(ENERGIA))
        self.assertLessEqual(
            {"/energy", "/lovelace/soojuspump", "/lovelace/ventilatsioon"}, links(ENERGIA)
        )

    def test_metadata_and_background(self):
        self.assertEqual(
            (ENERGIA["title"], ENERGIA["path"], ENERGIA["icon"], ENERGIA["max_columns"]),
            ("Energia", "energia", "mdi:lightning-bolt", 4),
        )
        self.assertEqual(ENERGIA["background"], VIEW["background"])

    def test_cards_are_the_repos_own(self):
        types = {c["type"] for s in ENERGIA["sections"] for c in s["cards"]}
        self.assertTrue(all(t.startswith("custom:khe-") for t in types))
        self.assertLessEqual(
            {"custom:khe-month-card", "custom:khe-period-card", "custom:khe-split-card"}, types
        )

    def card(self, kind):
        (found,) = [c for c in walk(ENERGIA) if c.get("type") == f"custom:khe-{kind}-card"]
        return found

    def test_the_period_card_and_the_split_read_the_same_statistics(self):
        period, split = self.card("period"), self.card("split")
        for key, want in {
            "consumption": D.CONSUMPTION,
            "cost": D.COST,
            "price": D.PRICE_STAT,
            "since": D.SINCE,
        }.items():
            with self.subTest(key):
                self.assertEqual(period[key], want)
                self.assertEqual(split[key], want)
        self.assertEqual(period["bands"], D.PRICE_BANDS)
        self.assertEqual(period["energy_path"], "/energy")

    def test_every_statistic_has_its_first_day(self):
        self.assertEqual(set(D.SINCE), {"kwh", "price", "parts", "readings", "heating"})
        for day in D.SINCE.values():
            self.assertEqual(date.fromisoformat(day).isoformat(), day)

    def test_every_split_row_has_a_statistic_and_a_view(self):
        plugs = {statistic for statistic, *_ in D.PLUGS}
        parts = [p for p in self.card("split")["parts"] if p["statistic"] not in plugs]
        for part in parts:
            with self.subTest(part=part["name"]):
                self.assertTrue(part["view"].startswith("/lovelace/"))
        # the boiler's month counter is the one with every hour, read with its false readings left out
        self.assertEqual(
            [p["statistic"] for p in parts], [D.BOILER_MONTH, D.VENT_MONTH, D.HEATER_MONTH]
        )
        self.assertEqual([p["name"] for p in parts if p.get("kind") == "month_counter"], ["Boiler"])

    def test_the_plugs_come_last_from_their_own_day_and_only_where_they_measured(self):
        rows = self.card("split")["parts"][-len(D.PLUGS) :]
        for row, (statistic, name, _icon, _color, since) in zip(rows, D.PLUGS, strict=True):
            with self.subTest(name):
                self.assertEqual((row["statistic"], row["since"]), (statistic, since))
                self.assertEqual(date.fromisoformat(since).isoformat(), since)
                self.assertTrue(row["hide_zero"])

    def test_the_months_come_from_the_statistics_the_card_names(self):
        month = self.card("month")
        self.assertNotIn("last_month", month)
        self.assertEqual(month["consumption"], D.CONSUMPTION)
        self.assertEqual(month["cost"], D.COST)


if __name__ == "__main__":
    unittest.main()
