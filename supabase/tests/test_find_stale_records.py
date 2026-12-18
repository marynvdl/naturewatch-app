"""The stale-record signals, the cut-out area, and the coverage totals, on
fixtures. No database and no network."""

from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location("find_stale_records", ROOT / "find_stale_records.py")
find_stale_records = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = find_stale_records
_spec.loader.exec_module(find_stale_records)

try:
    import shapely  # noqa: F401

    HAS_SHAPELY = True
except ImportError:
    HAS_SHAPELY = False


def place(year=None, area=100.0, status="Designated", reported=None, designation="Park"):
    return {
        "year": year,
        "area_km2": area,
        "status": status,
        "reported_km2": reported,
        "designation": designation,
    }


class SignalTest(unittest.TestCase):
    def test_newer_inside_older(self):
        selous = place(year=1905, area=41309)
        nyerere = place(year=2019, area=30893)
        # Nyerere is b: 76% of it lies inside Selous.
        signals = find_stale_records.pair_signals(selous, nyerere, 0.57, 0.76)
        self.assertIn("newer_inside_older", signals)
        self.assertNotIn("newer_inside_older", find_stale_records.pair_signals(selous, nyerere, 0.57, 0.5))

    def test_an_older_area_inside_a_newer_one_is_not_flagged(self):
        reserve = place(year=1950, area=50)
        park = place(year=2000, area=500)
        self.assertEqual(find_stale_records.pair_signals(reserve, park, 1.0, 0.1), [])

    def test_unknown_or_equal_years_give_no_order(self):
        self.assertIsNone(find_stale_records.older_and_newer(place(), place(year=2000)))
        self.assertIsNone(find_stale_records.older_and_newer(place(year=2000), place(year=2000)))
        self.assertEqual(
            find_stale_records.older_and_newer(place(year=2001), place(year=1999)), ("b", "a")
        )

    def test_mapped_far_from_reported(self):
        far = place(area=41309, reported=30000)
        near = place(area=100, reported=110)
        self.assertIn("mapped_far_from_reported", find_stale_records.pair_signals(far, near, 0.1, 0.1))
        self.assertNotIn(
            "mapped_far_from_reported", find_stale_records.pair_signals(near, place(), 0.1, 0.1)
        )
        self.assertIsNone(find_stale_records.reported_gap(place(reported=0)))

    def test_proposed_and_near_duplicate(self):
        signals = find_stale_records.pair_signals(place(status="Proposed"), place(), 0.95, 0.92)
        self.assertEqual(signals, ["proposed", "near_duplicate"])

    def test_older_without_newer(self):
        older = place(year=1905, area=41309)
        newer = place(year=2019, area=30893)
        self.assertAlmostEqual(
            find_stale_records.older_without_newer(older, newer, 23479), 17830
        )
        self.assertIsNone(find_stale_records.older_without_newer(place(), newer, 10))

    def test_status_and_year_come_from_the_lowest_site_pid(self):
        attributes = {
            "2": {"status": "Designated", "year": 1990, "reported_km2": 40.0},
            "10": {"status": "Proposed", "year": None, "reported_km2": 60.0},
        }
        found = find_stale_records.place_attributes(["2", "10"], attributes)
        self.assertEqual(found, {"status": "Proposed", "year": None, "reported_km2": 100.0})
        self.assertEqual(
            find_stale_records.place_attributes(["9"], attributes),
            {"status": None, "year": None, "reported_km2": None},
        )


@unittest.skipUnless(HAS_SHAPELY, "needs shapely")
class ShapeTest(unittest.TestCase):
    def square(self, x0, y0, side):
        import shapely

        return shapely.box(x0, y0, x0 + side, y0 + side)

    def test_report_rows_measure_shares_and_cut_out(self):
        older = place(year=1905, area=1.0) | {
            "place_id": "old", "name": "Old", "shape": self.square(0, 0, 1000),
        }
        newer = place(year=2019, area=0.25) | {
            "place_id": "new", "name": "New", "shape": self.square(0, 0, 500),
        }
        rows, measured = find_stale_records.build_rows(
            [{"a": "old", "b": "new", "status": "proposed"}], {"old": older, "new": newer}
        )
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row["a_share_inside_b"], 0.25)
        self.assertEqual(row["b_share_inside_a"], 1.0)
        self.assertEqual(row["signals"], "newer_inside_older")
        self.assertAlmostEqual(row["older_without_newer_km2"], 0.75)
        summary = find_stale_records.summarise("TZA", rows, measured, {"old": older, "new": newer})
        self.assertEqual(summary["pairs_by_signal"]["newer_inside_older"], 1)
        self.assertEqual(summary["pairs_with_no_signal"], 0)
        self.assertEqual(summary["pairs_flagged_at"]["newer_inside_share"]["0.9"], 1)

    def test_a_link_to_a_place_not_read_is_skipped(self):
        rows, _ = find_stale_records.build_rows([{"a": "x", "b": "y", "status": "proposed"}], {})
        self.assertEqual(rows, [])

    def test_coverage_totals_count_both_ways(self):
        places = [
            {"designation": "National Park", "shape": self.square(0, 0, 100)},
            {"designation": "National Park", "shape": self.square(1000, 0, 100)},
            {"designation": "Forest Reserve", "shape": self.square(2000, 0, 100)},
        ]
        osm = [
            {"shape": self.square(0, 0, 100), "tagged": True},
            {"shape": self.square(2000, 0, 40), "tagged": False},
            {"shape": self.square(5000, 0, 100), "tagged": True},
        ]
        totals = find_stale_records.coverage_totals(places, osm)
        self.assertEqual(totals["places"], 3)
        self.assertEqual(totals["matched_by_osm"], 1)
        self.assertEqual(totals["by_designation"]["National Park"], {"places": 2, "matched": 1, "missed": 1})
        self.assertEqual(totals["by_designation"]["Forest Reserve"]["missed"], 1)
        # The small one lies wholly inside a place; the far one inside none.
        self.assertEqual(totals["osm_areas_no_place_covers"], 1)
        self.assertEqual(totals["osm_areas_with_protection_tag"], 2)

    def test_a_small_area_inside_a_large_osm_park_is_not_matched(self):
        places = [{"designation": "Site of Special Scientific Interest", "shape": self.square(10, 10, 10)}]
        osm = [{"shape": self.square(0, 0, 1000), "tagged": True}]
        totals = find_stale_records.coverage_totals(places, osm)
        self.assertEqual(totals["matched_by_osm"], 0)
        # The park is ground no place covers by half.
        self.assertEqual(totals["osm_areas_no_place_covers"], 1)

    def test_coverage_writes_totals_only(self):
        totals = find_stale_records.coverage_totals([], [])
        self.assertEqual(
            set(totals),
            {"places", "matched_by_osm", "by_designation", "osm_areas",
             "osm_areas_no_place_covers", "osm_areas_with_protection_tag", "match_share"},
        )


if __name__ == "__main__":
    unittest.main()
