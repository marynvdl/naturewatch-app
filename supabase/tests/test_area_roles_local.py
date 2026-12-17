"""places.area_role, its decisions, and what the list reads show, against the local
database (Management Units task 01).

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running.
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

UNIT = "management_unit"
DESIGNATION = "additional_designation"


class AreaRolesLocalTest(overlap_review.OverlapReviewLocalTest):
    """Alpha is the park, Beta the area on it. The base class makes them."""

    def setUp(self):
        super().setUp()
        if self.conn.execute(
            "select to_regprocedure('public.set_area_role(uuid, text)') as f"
        ).fetchone()["f"] is None:
            self.conn.close()
            self.skipTest("the area roles migration is not applied")
        # The list keeps terrestrial conservation areas only.
        for place in (self.a, self.b):
            self.details(place)

    def details(self, place: str):
        self.conn.execute(
            "insert into public.conservation_area_details "
            "(place_id, designation, iso3, realm, source_id, source_release_id) "
            "values (%s, 'Zqx Reserve', '{GBR}', 'Terrestrial', 'wdpca', %s) "
            "on conflict (place_id) do nothing",
            (place, self.release),
        )

    def role(self, place: str) -> str | None:
        return self.conn.execute(
            "select area_role from public.places where id = %s", (place,)
        ).fetchone()["area_role"]

    def set_role(self, place: str, role: str, user_id="admin") -> str:
        return self.call(
            "select public.set_area_role(%s, %s) as role", (place, role), user_id
        )[0]["role"]

    def hide(self, place: str):
        return self.call(
            "select public.set_place_publication(%s, 'withdrawn', 'Not a place')", (place,)
        )

    def listed(self, user_id=None, search="", **filters) -> set[str]:
        names = "".join(f", {name} => %s" for name in filters)
        rows = self.call(
            "select unnest(public.place_kept_ids(array['conservation_area']"
            f"{names}))::text as id" if not search else
            "select id::text as id from public.place_window(array['conservation_area'], "
            f"p_search => %s{names})",
            ((search,) if search else ()) + tuple(filters.values()), user_id,
        )
        return {r["id"] for r in rows} & {self.a, self.b}

    # The column ----------------------------------------------------------------------------

    def test_the_role_follows_the_place_type(self):
        self.assertEqual(self.role(self.a), UNIT)
        self.assertIsNone(self.role(self.rec))
        self.conn.execute(
            "update public.places set place_type_id = 'ramsar_site' where id = %s", (self.a,)
        )
        self.assertIsNone(self.role(self.a))

    def test_an_unknown_role_is_refused(self):
        self.raises(self.errors.CheckViolation, self.conn.execute,
                    "update public.places set area_role = 'core' where id = %s", (self.a,))

    # Decisions -----------------------------------------------------------------------------

    def test_additional_designation_and_undo(self):
        self.assertEqual(self.review(self.pair, DESIGNATION, self.b), "confirmed")
        self.assertEqual((self.role(self.a), self.role(self.b)), (UNIT, DESIGNATION))
        row = self.place_row(self.b)
        self.assertEqual((row["publication_status"], row["stats_eligibility"]), ("published", "eligible"))
        ids = self.call("select public.additional_designation_ids()::text[] as ids", user_id=None)[0]["ids"]
        self.assertIn(self.b, ids)
        self.assertEqual(self.review(self.pair, "undo"), "proposed")
        self.assertEqual(self.role(self.b), UNIT)

    def test_undo_keeps_the_role_while_another_unit_is_there(self):
        unit, _ = self.place("Zqx Overlap Gamma")
        second = self.link(self.b, "overlaps", unit, 0.95, 0.1)
        self.review(self.pair, DESIGNATION, self.b)
        self.review(second, DESIGNATION, self.b)
        self.review(self.pair, "undo")
        self.assertEqual(self.role(self.b), DESIGNATION)
        self.review(second, "undo")
        self.assertEqual(self.role(self.b), UNIT)

    def test_replaced_and_undo(self):
        self.assertEqual(self.review(self.pair, "replaced", self.b), "confirmed")
        row = self.place_row(self.b)
        self.assertEqual(
            (row["publication_status"], row["withdrawal_reason"], row["stats_eligibility"]),
            ("withdrawn", "Replaced by Zqx Overlap Alpha", "excluded"),
        )
        self.review(self.pair, "undo")
        row = self.place_row(self.b)
        self.assertEqual((row["publication_status"], row["stats_eligibility"]), ("published", "pending"))

    def test_new_decisions_refused(self):
        bad = self.errors.InvalidParameterValue
        denied = self.errors.InsufficientPrivilege
        for decision in (DESIGNATION, "replaced"):
            self.raises(denied, self.review, self.pair, decision, self.b, user_id=self.other)
            self.raises(bad, self.review, self.pair, decision)
            self.raises(bad, self.review, self.pair, decision, self.rec)
            self.raises(bad, self.review, self.recognises, decision, self.a)
        unit, _ = self.place("Zqx Overlap Gamma")
        self.review(self.pair, DESIGNATION, self.b)
        third = self.link(self.b, "overlaps", unit, 0.95, 0.1)
        # Beta is no unit, so Gamma cannot sit on it or be replaced by it.
        for decision in (DESIGNATION, "replaced"):
            self.raises(bad, self.review, third, decision, unit)

    # A designation keeps a unit ----------------------------------------------------------------

    def test_the_last_unit_cannot_go(self):
        gone = self.errors.CheckViolation
        self.review(self.pair, DESIGNATION, self.b)
        with self.assertRaisesRegex(gone, "Zqx Overlap Beta is an additional designation"):
            self.conn.execute("savepoint s")
            self.hide(self.a)
        self.conn.execute("rollback to savepoint s")
        self.conn.execute("reset role")
        for status in ("rejected", "retired"):
            self.raises(gone, self.call,
                        "select public.set_place_relationship(%s, 'overlaps', %s, %s)",
                        (self.a, self.b, status))
        # With a second unit the first can go.
        unit, _ = self.place("Zqx Overlap Gamma")
        self.review(self.link(self.b, "overlaps", unit, 0.95, 0.1), "keep")
        self.hide(self.a)
        self.raises(gone, self.hide, unit)
        self.set_role(self.b, UNIT)
        self.hide(unit)

    def test_a_unit_with_a_designation_cannot_become_one(self):
        unit, _ = self.place("Zqx Overlap Gamma")
        self.review(self.pair, DESIGNATION, self.b)
        link = self.link(self.a, "overlaps", unit, 0.95, 0.1)
        self.raises(self.errors.CheckViolation, self.review, link, DESIGNATION, self.a)

    def test_a_hidden_designation_comes_back_only_with_a_unit(self):
        self.review(self.pair, DESIGNATION, self.b)
        self.hide(self.b)
        self.hide(self.a)
        self.raises(self.errors.CheckViolation, self.call,
                    "select public.set_place_publication(%s, 'published')", (self.b,))

    def test_set_area_role(self):
        bad = self.errors.InvalidParameterValue
        self.raises(bad, self.set_role, self.b, DESIGNATION)
        self.review(self.pair, "keep")
        self.assertEqual(self.set_role(self.b, DESIGNATION), DESIGNATION)
        self.assertEqual(self.set_role(self.b, UNIT), UNIT)
        self.raises(bad, self.set_role, self.b, "core")
        self.raises(bad, self.set_role, self.rec, UNIT)
        self.raises(self.errors.InsufficientPrivilege, self.set_role, self.b, UNIT, user_id=self.other)
        self.raises(self.errors.InsufficientPrivilege, self.set_role, self.b, UNIT, user_id=None)

    def test_role_changes_are_audited(self):
        self.review(self.pair, DESIGNATION, self.b)
        rows = self.conn.execute(
            "select actor::text as actor, new_values ->> 'area_role' as role from public.audit_log "
            "where table_name = 'places' and row_id = %s", (self.b,)
        ).fetchall()
        self.assertIn({"actor": self.admin, "role": DESIGNATION}, [dict(r) for r in rows])

    # What the reads show ---------------------------------------------------------------------

    def test_browsing_leaves_designations_out_and_search_finds_them(self):
        self.assertEqual(self.listed(), {self.a, self.b})
        before = self.stats_count()
        self.review(self.pair, DESIGNATION, self.b)
        self.assertEqual(self.listed(), {self.a})
        self.assertEqual(self.stats_count(), before - 1)
        self.assertEqual(self.listed(search="Zqx Overlap"), {self.a, self.b})
        view = {"p_west": 29, "p_south": -21, "p_east": 31, "p_north": -19}
        self.assertEqual(self.listed(search="Zqx Overlap", **view), {self.a, self.b})
        seen = self.call(
            "select id::text as id from public.place_window(array['conservation_area'], "
            "p_west => 29, p_south => -21, p_east => 31, p_north => -19)", user_id=None)
        ids = {r["id"] for r in seen}
        self.assertIn(self.a, ids)
        self.assertNotIn(self.b, ids)

    def stats_count(self) -> int:
        return self.call(
            "select place_count from public.place_filter_stats(array['conservation_area'])",
            user_id=None)[0]["place_count"]

    def test_the_review_filters_keep_designations(self):
        unit, _ = self.place("Zqx Overlap Gamma")
        self.link(self.b, "overlaps", unit, 0.95, 0.1)
        self.review(self.pair, DESIGNATION, self.b)
        self.assertEqual(self.listed("admin", p_overlap_review="overlaps"), {self.b})

    def test_listed_places_keeps_designations_for_stats(self):
        self.review(self.pair, DESIGNATION, self.b)
        rows = self.call(
            "select area_role from public.listed_places where id = %s", (self.b,), user_id=None)
        self.assertEqual([r["area_role"] for r in rows], [DESIGNATION])


if __name__ == "__main__":
    unittest.main()
