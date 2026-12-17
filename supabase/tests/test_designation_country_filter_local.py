"""The list reads filtered by country and designation, against the local database
(Management Units task 02).

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running or lacks the migration.
"""

from __future__ import annotations

import importlib.util
import unittest
from pathlib import Path

_local = importlib.util.spec_from_file_location(
    "test_overlap_review_local", Path(__file__).parent / "test_overlap_review_local.py"
)
overlap_review = importlib.util.module_from_spec(_local)
_local.loader.exec_module(overlap_review)

AREA = "conservation_area"
RESERVE = "Zqx Reserve"


class DesignationCountryFilterLocalTest(unittest.TestCase):
    """Alpha is a park in two countries, Beta a reserve on it, and Rec a recognition."""

    # Borrowed, not inherited, so the overlap tests do not run twice.
    setUp = overlap_review.OverlapReviewLocalTest.setUp
    tearDown = overlap_review.OverlapReviewLocalTest.tearDown
    place = overlap_review.OverlapReviewLocalTest.place
    user = overlap_review.OverlapReviewLocalTest.user
    act_as = overlap_review.OverlapReviewLocalTest.act_as
    boundary_of = overlap_review.OverlapReviewLocalTest.boundary_of
    link = overlap_review.OverlapReviewLocalTest.link
    call = overlap_review.OverlapReviewLocalTest.call
    review = overlap_review.OverlapReviewLocalTest.review

    def ready(self):
        if self.conn.execute(
            "select to_regprocedure('public.filter_designations(text[])') as f"
        ).fetchone()["f"] is None:
            self.skipTest("the designation and country filter migration is not applied")
        self.details(AREA, self.a, "Zqx Park", "{GBR,IRL}")
        self.details(AREA, self.b, RESERVE, "{GBR}")
        self.details("recognition", self.rec, "Zqx Site", "{GBR}")

    def details(self, kind: str, place: str, designation: str, iso3: str):
        self.conn.execute(
            f"insert into public.{kind}_details "
            "(place_id, designation, iso3, realm, source_id, source_release_id) "
            "values (%s, %s, %s, 'Terrestrial', 'wdpca', %s) on conflict (place_id) do update "
            "set designation = excluded.designation, iso3 = excluded.iso3, realm = excluded.realm",
            (place, designation, iso3, self.release),
        )

    def kept(self, countries=None, designations=None, types=(AREA,)) -> set[str]:
        rows = self.call(
            "select unnest(public.place_kept_ids(%s::text[], p_iso3 => %s::text[], "
            "p_designations => %s::text[]))::text as id",
            (list(types), countries, designations), None,
        )
        return {r["id"] for r in rows} & {self.a, self.b, self.rec}

    def make_additional(self):
        self.review(self.pair, "additional_designation", self.b)

    def test_country_matches_any_code(self):
        self.ready()
        self.assertEqual(self.kept(["IRL"]), {self.a})
        self.assertEqual(self.kept(["GBR"]), {self.a, self.b})
        self.assertEqual(self.kept(["IRL", "FRA"]), {self.a})
        self.assertEqual(self.kept(["FRA"]), set())
        self.assertEqual(self.kept([]), {self.a, self.b})

    def test_designation_ignores_capitals_and_spaces(self):
        self.ready()
        self.assertEqual(self.kept(None, [" zqx RESERVE "]), {self.b})
        self.assertEqual(self.kept(["IRL"], [RESERVE]), set())
        self.assertEqual(self.kept(["GBR"], [RESERVE, "Zqx Park"]), {self.a, self.b})

    def test_designation_leaves_recognitions_alone(self):
        self.ready()
        type_id = self.conn.execute(
            "select place_type_id from public.places where id = %s", (self.rec,)
        ).fetchone()["place_type_id"]
        self.assertEqual(
            self.kept(["GBR"], [RESERVE], (AREA, type_id)), {self.b, self.rec}
        )
        self.assertEqual(self.kept(["FRA"], None, (AREA, type_id)), set())

    def test_additional_designation_needs_a_designation(self):
        self.ready()
        self.make_additional()
        self.assertEqual(self.kept(["GBR"]), {self.a})
        self.assertEqual(self.kept(["GBR"], [RESERVE]), {self.b})

    def test_every_read_follows(self):
        self.ready()
        self.make_additional()
        chosen = (["GBR"], [RESERVE])
        tail = "p_iso3 => %s::text[], p_designations => %s::text[])"
        one = f"array['{AREA}'], "
        window = self.call(f"select id::text, total_count from public.place_window({one}{tail}",
                           chosen, None)
        self.assertEqual([(r["id"], r["total_count"]) for r in window], [(self.b, 1)])
        count = self.call(f"select public.place_window_count({one}{tail} as n", chosen, None)
        self.assertEqual(count[0]["n"], 1)
        rank = self.call(f"select public.place_rank({one}%s, {tail} as n",
                         (self.b, *chosen), None)
        self.assertEqual(rank[0]["n"], 0)
        stats = self.call(f"select * from public.place_filter_stats({one}{tail}", chosen, None)
        self.assertEqual(stats[0]["place_count"], 1)
        extent = self.call(f"select * from public.place_extent({one}{tail}", chosen, None)
        box = self.conn.execute(
            "select bbox_west, bbox_north from public.place_boundaries "
            "where place_id = %s and is_current", (self.b,)
        ).fetchone()
        self.assertEqual((extent[0]["west"], extent[0]["north"]),
                         (box["bbox_west"], box["bbox_north"]))
        inside = self.call(
            f"select id::text from public.place_window({one}p_west => -180, p_south => -90, "
            f"p_east => 180, p_north => 90, {tail}", chosen, None)
        self.assertEqual([r["id"] for r in inside], [self.b])

    def test_the_choices_join_spellings_and_count_designations(self):
        self.ready()
        self.make_additional()
        self.details(AREA, self.a, "zqx reserve", "{GBR,IRL}")

        def choices(countries):
            rows = self.call("select * from public.filter_designations(%s::text[])",
                             (countries,), None)
            return {r["designation"]: r["place_count"] for r in rows
                    if r["designation"].lower() == RESERVE.lower()}

        every = choices(None)
        self.assertEqual(list(every.values()), [2])
        self.assertEqual(choices(["IRL"]), {next(iter(every)): 1})
        self.assertEqual(choices(["FRA"]), {})


if __name__ == "__main__":
    unittest.main()
