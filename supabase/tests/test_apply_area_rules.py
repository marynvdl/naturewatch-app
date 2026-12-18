"""The area rule decisions, on fixtures. No database and no network."""

from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("apply_area_rules", ROOT / "apply_area_rules.py")
apply_area_rules = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = apply_area_rules
_spec.loader.exec_module(apply_area_rules)

ADDITIONAL = apply_area_rules.ADDITIONAL
KEEP = apply_area_rules.KEEP


def place(name, designation, area):
    return {"name": name, "designation": designation, "area_km2": area, "role": "management_unit"}


def link(link_id, a, b, a_share, b_share):
    return {"link_id": link_id, "a": a, "b": b, "a_share": a_share, "b_share": b_share}


class GbrRulesTest(unittest.TestCase):
    """The rules file as committed, on places shaped like Dartmoor's."""

    def setUp(self):
        self.rules = apply_area_rules.load_rules("GBR")
        self.places = {
            "park": place("Dartmoor", "National Park", 956),
            "north": place("North Dartmoor", "Site of Special Scientific Interest", 136),
            "south": place("South Dartmoor", "Site of Special Scientific Interest", 70),
            "trow": place("Trowlesworthy", "Nature Reserve", 14),
            "aonb": place("Quantocks", "Area Of Outstanding Natural Beauty", 99),
            "assi": place("Slieve", "Area of Special Scientific Interest", 20),
            "nnr": place("Big NNR", "National Nature Reserve", 40),
            "sssi": place("Small SSSI", "Site of Special Scientific Interest", 30),
            "nr": place("Plural", "Nature Reserves", 12),
            "nsa": place("Scenic", "National Scenic Area", 400),
            "wild": place("Wild", "Wildland reserve", 50),
        }

    def decide(self, links, places=None):
        rows = apply_area_rules.decide(links, places or self.places, self.rules)
        return {row["link_id"]: row for row in rows}, rows

    def test_a_site_in_a_park_is_added(self):
        rows, _ = self.decide([link("1", "park", "north", 0.14, 1.0)])
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"], rows["1"]["unit_name"]),
                         (ADDITIONAL, "north", "Dartmoor"))

    def test_the_minimum_share(self):
        rows, _ = self.decide([link("1", "north", "park", 0.75, 0.1),
                               link("2", "south", "park", 0.7499, 0.05)])
        self.assertEqual(rows["1"]["decision"], ADDITIONAL)
        self.assertEqual((rows["2"]["decision"], rows["2"]["note"]), ("", "below the minimum share"))

    def test_case_and_spelling(self):
        rows, _ = self.decide([link("1", "assi", "aonb", 1.0, 0.2),
                               link("2", "nr", "nnr", 0.9, 0.3)])
        self.assertEqual(rows["1"]["added_place_id"], "assi")
        self.assertEqual(rows["2"]["added_place_id"], "nr")

    def test_the_chain_hangs_from_the_park(self):
        rows, ordered = self.decide([
            link("1", "south", "trow", 0.17, 0.84),
            link("2", "park", "south", 0.07, 1.0),
            link("3", "park", "trow", 0.01, 1.0),
        ])
        self.assertEqual(rows["2"]["added_place_id"], "south")
        self.assertEqual((rows["3"]["added_place_id"], rows["3"]["unit_name"]), ("trow", "Dartmoor"))
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"]), (KEEP, ""))
        # Keep comes after both roles are set.
        self.assertEqual([r["link_id"] for r in ordered], ["2", "3", "1"])

    def test_a_chain_without_a_shared_unit_stays_proposed(self):
        rows, _ = self.decide([
            link("1", "south", "trow", 0.17, 0.84),
            link("2", "park", "south", 0.07, 1.0),
        ])
        self.assertEqual((rows["1"]["decision"], rows["1"]["note"]),
                         ("", "the outer area is an additional designation"))

    def test_the_smaller_end_of_a_near_duplicate_is_added(self):
        rows, _ = self.decide([link("1", "nnr", "sssi", 0.8, 0.95)])
        self.assertEqual(rows["1"]["added_place_id"], "sssi")

    def test_an_area_holding_others_is_not_added(self):
        # A later rule would make the SSSI, which already holds the reserve, an
        # additional designation: its reserve would be left without a unit.
        rules = {"country": "GBR", "min_share": 0.75, "rules": [
            {"label": "one", "units": ["Site of Special Scientific Interest"],
             "additional": ["Nature Reserve"]},
            {"label": "two", "units": ["Wildland reserve"],
             "additional": ["Site of Special Scientific Interest"]},
        ]}
        rows = {r["link_id"]: r for r in apply_area_rules.decide([
            link("1", "sssi", "trow", 0.3, 0.9),
            link("2", "sssi", "wild", 0.8, 0.4),
        ], self.places, rules)}
        self.assertEqual(rows["1"]["added_place_id"], "trow")
        self.assertEqual((rows["2"]["decision"], rows["2"]["note"]),
                         ("", "the inner area holds additional designations"))

    def test_the_largest_unit_claims_first(self):
        rows, _ = self.decide([
            link("1", "nr", "sssi", 0.9, 0.3),
            link("2", "nnr", "sssi", 0.2, 0.95),
            link("3", "nr", "nnr", 0.95, 0.3),
        ])
        # The NNR (40) is larger than the SSSI (30): the SSSI is added to it,
        # and the reserve inside the SSSI goes to the NNR too.
        self.assertEqual(rows["2"]["added_place_id"], "sssi")
        self.assertEqual(rows["3"]["added_place_id"], "nr")
        self.assertEqual(rows["1"]["decision"], KEEP)

    def test_no_rule(self):
        rows, _ = self.decide([link("1", "nsa", "park", 0.95, 0.4),
                               link("2", "wild", "sssi", 0.95, 0.4)])
        self.assertEqual([(r["decision"], r["note"]) for r in rows.values()],
                         [("", "no rule"), ("", "no rule")])

    def test_an_exception(self):
        rules = dict(self.rules, exceptions=["1"])
        rows = apply_area_rules.decide([link("1", "park", "north", 0.14, 1.0)], self.places, rules)
        self.assertEqual((rows[0]["decision"], rows[0]["note"]), ("", "exception"))

    def test_the_summary(self):
        _, rows = self.decide([
            link("1", "park", "north", 0.14, 1.0),
            link("2", "nsa", "park", 0.95, 0.4),
        ])
        summary = apply_area_rules.summarise("GBR", rows, self.rules)
        self.assertEqual(summary["by_decision"], {ADDITIONAL: 1, KEEP: 0, "undecided": 1})
        self.assertEqual(summary["units"], {"Dartmoor": ["North Dartmoor"]})
        self.assertEqual(summary["undecided_by_designation_pair"],
                         {"National Park / National Scenic Area": 1})
        json.dumps(summary)


class RulesFileTest(unittest.TestCase):
    def test_a_rules_file_for_another_country_is_refused(self):
        with self.assertRaises(SystemExit):
            apply_area_rules.load_rules("TZA")


if __name__ == "__main__":
    unittest.main()
