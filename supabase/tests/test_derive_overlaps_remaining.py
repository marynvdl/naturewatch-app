"""derive_overlaps.py remaining, on fixtures. No database and no network."""

from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("derive_overlaps", ROOT / "derive_overlaps.py")
derive_overlaps = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = derive_overlaps
_spec.loader.exec_module(derive_overlaps)


def place(name, role="management_unit", iso3=("ZQX",), redrawn=False):
    return {"name": name, "designation": "Park", "role": role, "iso3": list(iso3), "redrawn": redrawn}


class RemainingTest(unittest.TestCase):
    def setUp(self):
        self.places = {
            "a": place("A"), "b": place("B"), "c": place("C"), "d": place("D"),
            "e": place("E", role="additional_designation"),
            "f": place("F", iso3=("ZQY",)),
            "s": place("Selous", redrawn=True),
        }

    def run_it(self, pairs, links=None):
        return derive_overlaps.remaining_pairs(pairs, self.places, links or {})

    def test_bands_and_states(self):
        rows, summary = self.run_it(
            [("a", "b", "5", "0.95", "0.1"), ("a", "c", "2", "0.6", "0.2"),
             ("b", "d", "1", "0.1", "0.3"), ("c", "d", "1", "0.01", "0.05")],
            {("a", "b"): {"status": "confirmed", "a_share": 0.95, "b_share": 0.1},
             ("c", "a"): {"status": "proposed", "a_share": 0.2, "b_share": 0.6}})
        self.assertEqual([r["band"] for r in rows], ["90-100%", "50-75%", "25-50%", "1-25%"])
        self.assertEqual([r["state"] for r in rows], ["kept", "proposed", "never_loaded", "never_loaded"])
        self.assertEqual(summary["by_band"]["90-100%"]["kept"], 1)
        self.assertEqual(summary["by_country"]["ZQX"], {"pairs": 4, "at_50": 2})

    def test_an_additional_designation_is_left_out(self):
        rows, summary = self.run_it([("a", "e", "5", "0.1", "1.0")])
        self.assertEqual((rows, summary["pairs"]), ([], 0))

    def test_a_pair_across_borders(self):
        rows, _ = self.run_it([("a", "f", "5", "0.1", "0.2")])
        self.assertEqual(rows[0]["country"], "across borders")

    def test_same_shapes_never_loaded_are_counted_apart(self):
        rows, summary = self.run_it([("a", "b", "29", "1.0", "1.0"), ("a", "c", "29", "1.0", "1.0"),
                                     ("b", "c", "29", "1.0", "1.0"), ("c", "d", "29", "1.0", "1.0")],
                                    {("c", "d"): {"status": "confirmed", "a_share": 1.0, "b_share": 1.0}})
        self.assertEqual([r["state"] for r in rows], ["kept"])
        self.assertEqual(summary["same_shape_never_loaded"], {"pairs": 3, "places": 3})

    def test_a_redrawn_place_is_listed_apart(self):
        rows, summary = self.run_it(
            [("s", "a", "9000", "0.4", "0.76")],
            {("s", "a"): {"status": "proposed", "a_share": 0.0, "b_share": 0.00005}})
        self.assertEqual(rows, [])
        self.assertEqual(summary["redrawn_apart"],
                         [{"a_name": "Selous", "b_name": "A", "state": "proposed", "stored_share": 0.00005}])


if __name__ == "__main__":
    unittest.main()
