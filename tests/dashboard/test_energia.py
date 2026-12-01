"""Tests of the A3 Energia view (ADR-008, ADR-020)."""

import unittest
from datetime import date

from helpers import HOUSE, MODEL, PEOPLE, ids, links, walk

import dashboard as D

VIEW = D.build(HOUSE, PEOPLE, MODEL)["views"][0]
ENERGIA = D.energia()


class Energia(unittest.TestCase):
    def test_entities_and_links_are_present(self):
        expected = {
            D.MONTH,
            D.TODAY,
            D.YESTERDAY,
            D.CONSUMPTION,
            D.COST,
            D.STALE,
            D.BOILER_TODAY,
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
            ("Energia", "energia", "mdi:lightning-bolt", 2),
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
        self.assertEqual(set(D.SINCE), {"kwh", "price", "parts"})
        for day in D.SINCE.values():
            self.assertEqual(date.fromisoformat(day).isoformat(), day)

    def test_every_split_row_has_a_statistic_and_a_view(self):
        parts = self.card("split")["parts"]
        for part in parts:
            with self.subTest(part=part["name"]):
                self.assertTrue(part["view"].startswith("/lovelace/"))
        # the boiler's month statistic counts false readings
        self.assertEqual(
            [p["statistic"] for p in parts], [D.BOILER_TODAY, D.VENT_MONTH, D.HEATER_MONTH]
        )
        # the boiler reports whole kWh, so its hours and euros are about right
        self.assertEqual([p["name"] for p in parts if p.get("approx")], ["Boiler"])

    def test_the_months_come_from_the_statistics_the_card_names(self):
        month = self.card("month")
        self.assertNotIn("last_month", month)
        self.assertEqual(month["consumption"], D.CONSUMPTION)
        self.assertEqual(month["cost"], D.COST)


if __name__ == "__main__":
    unittest.main()
