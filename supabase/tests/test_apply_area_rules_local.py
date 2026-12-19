"""apply_area_rules.py apply, against the local database (Management Units task 04).

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running.
"""

from __future__ import annotations

import csv
import importlib.util
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_local = importlib.util.spec_from_file_location(
    "test_overlap_review_local", Path(__file__).parent / "test_overlap_review_local.py"
)
overlap_review = importlib.util.module_from_spec(_local)
_local.loader.exec_module(overlap_review)
_spec = importlib.util.spec_from_file_location("apply_area_rules", ROOT / "apply_area_rules.py")
apply_area_rules = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = apply_area_rules
_spec.loader.exec_module(apply_area_rules)

COUNTRY = "ZQX"


def square(size: float) -> str:
    return (f"MULTIPOLYGON(((30 -20, {30 + size} -20, {30 + size} {-20 + size}, "
            f"30 {-20 + size}, 30 -20)))")


class ApplyAreaRulesLocalTest(overlap_review.OverlapReviewLocalTest):
    """Alpha is a National Park and Beta an SSSI 92% inside it. Gamma is a nature
    reserve inside both."""

    def setUp(self):
        super().setUp()
        if self.conn.execute(
            "select to_regprocedure('public.set_area_role(uuid, text)') as f"
        ).fetchone()["f"] is None:
            self.conn.close()
            self.skipTest("the area roles migration is not applied")
        self.c, _ = self.place("Zqx Overlap Gamma")
        for place_id, designation, size in (
            (self.a, "National Park", 0.2),
            (self.b, "Site of Special Scientific Interest", 0.1),
            (self.c, "Nature Reserve", 0.05),
        ):
            self.conn.execute(
                "update public.conservation_area_details set designation = %s, iso3 = %s "
                "where place_id = %s", (designation, [COUNTRY], place_id))
            self.conn.execute(
                "update public.place_boundaries set geom = extensions.ST_GeomFromText(%s, 4326)"
                "::extensions.geometry(MultiPolygon, 4326) where place_id = %s and is_current",
                (square(size), place_id))
        self.park_reserve = self.link(self.a, "overlaps", self.c, 0.06, 1.0)
        self.site_reserve = self.link(self.b, "overlaps", self.c, 0.25, 0.9)
        self.rules = dict(apply_area_rules.load_rules("GBR"), country=COUNTRY)
        self.work = tempfile.TemporaryDirectory()
        self.env = {k: os.environ.get(k) for k in ("AREA_RULES_WORK_DIR", "ADMIN_USER_ID")}
        os.environ["AREA_RULES_WORK_DIR"] = self.work.name
        os.environ["ADMIN_USER_ID"] = self.admin

    def tearDown(self):
        for key, value in self.env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        self.work.cleanup()
        super().tearDown()

    def role(self, place_id: str) -> str:
        return self.conn.execute(
            "select area_role from public.places where id = %s", (place_id,)
        ).fetchone()["area_role"]

    def status(self, link_id: str) -> str | None:
        row = self.conn.execute(
            "select status from public.place_relationships where id = %s", (link_id,)
        ).fetchone()
        return row and row["status"]

    def run_report(self) -> dict:
        return apply_area_rules.report(COUNTRY, conn=self.conn, rules=self.rules)

    def run_apply(self) -> dict:
        return apply_area_rules.apply(COUNTRY, conn=self.conn, rules=self.rules, commit=False)

    def test_report_then_apply(self):
        summary = self.run_report()
        self.assertEqual(summary["by_decision"],
                         {"additional_designation": 2, "keep": 1, "replaced": 0, "redrawn": 0,
                          "undecided": 0})
        self.assertEqual(self.role(self.b), "management_unit")
        self.assertEqual(self.run_apply(),
                         {"additional_designation": 2, "keep": 1, "replaced": 0})
        self.assertEqual((self.role(self.a), self.role(self.b), self.role(self.c)),
                         ("management_unit", "additional_designation", "additional_designation"))
        for link_id in (self.pair, self.park_reserve, self.site_reserve):
            self.assertEqual(self.status(link_id), "confirmed")
        reviewer = self.conn.execute(
            "select reviewed_by::text as id from public.place_relationships where id = %s",
            (self.pair,)).fetchone()["id"]
        self.assertEqual(reviewer, self.admin)
        with open(Path(self.work.name) / "area_rules_zqx_applied.csv", newline="") as handle:
            applied = [row["link_id"] for row in csv.DictReader(handle)]
        self.assertEqual(applied[-1], self.site_reserve)

    def test_each_link_can_be_undone(self):
        self.run_report()
        self.run_apply()
        for link_id in (self.site_reserve, self.park_reserve, self.pair):
            self.assertEqual(self.review(link_id, "undo"), "proposed")
        self.assertEqual((self.role(self.b), self.role(self.c)),
                         ("management_unit", "management_unit"))

    def publication(self, place_id: str) -> tuple[str, str | None]:
        row = self.conn.execute(
            "select publication_status, withdrawal_reason from public.places where id = %s",
            (place_id,)).fetchone()
        return row["publication_status"], row["withdrawal_reason"]

    def test_a_replaced_decision_hides_the_place_and_undo_shows_it(self):
        self.rules["decisions"] = [{
            "link": self.pair, "decision": "replaced", "place": self.b,
            "reason": "Absorbed by the park", "source": "A gazette notice, 2005",
        }]
        summary = self.run_report()
        self.assertEqual(summary["by_decision"]["replaced"], 1)
        self.assertEqual(summary["replaced"][0]["source"], "A gazette notice, 2005")
        self.assertEqual(self.run_apply()["replaced"], 1)
        status, reason = self.publication(self.b)
        self.assertEqual(status, "withdrawn")
        self.assertTrue(reason.startswith("Replaced by"))
        self.assertEqual(self.status(self.pair), "confirmed")
        self.assertEqual(self.review(self.pair, "undo"), "proposed")
        self.assertEqual(self.publication(self.b), ("published", None))

    def test_a_redrawn_decision_leaves_the_link_proposed(self):
        self.rules["decisions"] = [{
            "link": self.pair, "decision": "redrawn", "place": self.a,
            "reason": "Redrawn without the other", "source": "WDPCA",
        }]
        self.run_report()
        self.run_apply()
        self.assertEqual(self.status(self.pair), "proposed")
        with open(Path(self.work.name) / "area_rules_zqx_applied.csv", newline="") as handle:
            applied = [row["link_id"] for row in csv.DictReader(handle)]
        self.assertNotIn(self.pair, applied)

    def test_a_report_that_no_longer_matches_is_refused(self):
        self.run_report()
        self.conn.execute(
            "update public.place_relationships set subject_coverage = 0.5, object_coverage = 0.5 "
            "where id = %s", (self.pair,))
        with self.assertRaises(SystemExit):
            self.run_apply()

    def test_apply_without_a_report_is_refused(self):
        with self.assertRaises(SystemExit):
            self.run_apply()

    def test_a_non_admin_is_refused(self):
        self.run_report()
        os.environ["ADMIN_USER_ID"] = self.other
        with self.assertRaises(SystemExit):
            self.run_apply()

    def test_an_error_rolls_the_whole_run_back(self):
        self.run_report()
        original = apply_area_rules.apply_decisions
        calls = []

        def failing(conn, rows, admin_id):
            original(conn, [row for row in rows if row["link_id"] == self.pair], admin_id)
            calls.append(self.status(self.pair))
            raise RuntimeError("stop")

        apply_area_rules.apply_decisions = failing
        try:
            with self.assertRaises(RuntimeError):
                self.run_apply()
        finally:
            apply_area_rules.apply_decisions = original
        self.assertEqual(calls, ["confirmed"])
        # The rollback took the confirmed link with it, and the fixtures too.
        self.assertIsNone(self.status(self.pair))


    def second_country(self) -> dict:
        """Gamma moves to a second country with a rules file of its own, and its links
        leave the first country's batch."""
        other = "ZQY"
        self.conn.execute(
            "update public.conservation_area_details set iso3 = %s where place_id = %s",
            ([other], self.c))
        self.d, _ = self.place("Zqy Overlap Delta")
        self.conn.execute(
            "update public.conservation_area_details set designation = 'National Park', iso3 = %s "
            "where place_id = %s", ([other], self.d))
        self.conn.execute(
            "update public.conservation_area_details set designation = 'Nature Reserve' "
            "where place_id = %s", (self.c,))
        self.delta_gamma = self.link(self.d, "overlaps", self.c, 0.1, 0.95)
        return {COUNTRY: self.rules, other: dict(self.rules, country=other)}

    def test_a_batch_of_two_countries_applies_in_one_go(self):
        rules_by = self.second_country()
        batch = apply_area_rules.report_batch("zq", list(rules_by), conn=self.conn,
                                              rules_by=rules_by)
        # Alpha-Gamma and Beta-Gamma now cross two countries.
        self.assertEqual(batch["links_with_another_country"], 4)
        self.assertEqual(batch["by_country"]["ZQY"]["additional_designation"], 1)
        applied = apply_area_rules.apply_batch(list(rules_by), conn=self.conn, rules_by=rules_by,
                                               commit=False)
        self.assertEqual(applied["ZQX"]["additional_designation"], 1)
        self.assertEqual(applied["ZQY"]["additional_designation"], 1)
        self.assertEqual((self.role(self.b), self.role(self.c)),
                         ("additional_designation", "additional_designation"))
        self.assertEqual(self.status(self.park_reserve), "proposed")

    def test_a_batch_is_refused_when_one_country_no_longer_matches(self):
        rules_by = self.second_country()
        apply_area_rules.report_batch("zq", list(rules_by), conn=self.conn, rules_by=rules_by)
        self.conn.execute(
            "update public.place_relationships set subject_coverage = 0.5, object_coverage = 0.5 "
            "where id = %s", (self.delta_gamma,))
        with self.assertRaises(SystemExit):
            apply_area_rules.apply_batch(list(rules_by), conn=self.conn, rules_by=rules_by,
                                         commit=False)
        # The refusal rolled back before any review, and the fixtures with it.
        self.assertIsNone(self.status(self.pair))

# The base class's own tests run in their own file.
for _name in dir(overlap_review.OverlapReviewLocalTest):
    if _name.startswith("test_") and _name not in ApplyAreaRulesLocalTest.__dict__:
        setattr(ApplyAreaRulesLocalTest, _name, None)


if __name__ == "__main__":
    unittest.main()
