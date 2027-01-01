"""The packages behind the numbers on the family's page."""

import pathlib
import re
import unittest

PACKAGES = pathlib.Path(__file__).resolve().parents[2] / "config/packages"


class Numbers(unittest.TestCase):
    def test_the_price_now_turns_on_the_hour(self):
        text = (PACKAGES / "energy_price.yaml").read_text()
        block = text[: text.index('- name: "Elektri hinna tase"')].rsplit("  - triggers:", 1)[1]
        self.assertIn("0", re.findall(r'minutes: "(\d+)"', block))

    def test_the_rain_notice_says_what_its_number_is(self):
        text = (PACKAGES / "pergola.yaml").read_text()
        (line,) = [x for x in text.splitlines() if "Sajab (" in x]
        self.assertIn("mm viimase 15 minutiga", line)
