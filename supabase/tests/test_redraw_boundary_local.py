"""redraw_boundary.py cut, submit and retire-redrawn, against the local database
(Management Units task 05).

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running.
"""

from __future__ import annotations

import importlib.util
import json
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
_spec = importlib.util.spec_from_file_location("redraw_boundary", ROOT / "redraw_boundary.py")
redraw_boundary = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = redraw_boundary
_spec.loader.exec_module(redraw_boundary)

# Alpha is the old reserve. Beta, the new park, takes its western three quarters.
ALPHA = "MULTIPOLYGON(((30 -20, 30.4 -20, 30.4 -19.8, 30 -19.8, 30 -20)))"
BETA = "MULTIPOLYGON(((30 -20, 30.3 -20, 30.3 -19.8, 30 -19.8, 30 -20)))"


class RedrawBoundaryLocalTest(overlap_review.OverlapReviewLocalTest):
    def setUp(self):
        super().setUp()
        if self.conn.execute(
            "select to_regprocedure('public.submit_boundary(uuid, jsonb, text, uuid, text, uuid)') as f"
        ).fetchone()["f"] is None:
            self.conn.close()
            self.skipTest("the boundary source migration is not applied")
        for place_id, shape in ((self.a, ALPHA), (self.b, BETA)):
            self.conn.execute(
                "update public.place_boundaries set geom = extensions.ST_GeomFromText(%s, 4326)"
                "::extensions.geometry(MultiPolygon, 4326) where place_id = %s and is_current",
                (shape, place_id))
        self.work = tempfile.TemporaryDirectory()
        self.env = {k: os.environ.get(k) for k in ("REDRAW_WORK_DIR", "ADMIN_USER_ID")}
        os.environ["REDRAW_WORK_DIR"] = self.work.name
        os.environ["ADMIN_USER_ID"] = self.admin

    def tearDown(self):
        for key, value in self.env.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value
        self.work.cleanup()
        super().tearDown()

    def redraw(self) -> str:
        result = redraw_boundary.cut(self.a, self.b, self.conn)
        shape = json.loads(Path(result["file"]).read_text())
        return redraw_boundary.submit(self.a, shape, "wdpca", self.conn,
                                      derived_from=result["cut_from_boundary_id"])

    def test_cut_leaves_out_the_other_place(self):
        result = redraw_boundary.cut(self.a, self.b, self.conn)
        self.assertEqual(result["cut_from_boundary_id"], self.a_boundary)
        self.assertLess(result["overlap_left_km2"], 0.001)
        # 0.1 by 0.2 degrees near 20 degrees south is about 230 km².
        self.assertTrue(200 < result["area_km2"] < 260, result["area_km2"])
        self.assertEqual(json.loads(Path(result["file"]).read_text())["type"], "MultiPolygon")

    def test_submit_makes_the_cut_current_and_keeps_the_wdpca_version(self):
        new = self.redraw()
        rows = self.conn.execute(
            "select id::text as id, is_current, source_id, derived_from_boundary_id::text as derived "
            "from public.place_boundaries where place_id = %s order by version_number", (self.a,)
        ).fetchall()
        self.assertEqual([(r["id"], r["is_current"], r["source_id"]) for r in rows],
                         [(self.a_boundary, False, "wdpca"), (new, True, "wdpca")])
        self.assertEqual(rows[1]["derived"], self.a_boundary)

    def test_retire_redrawn_retires_a_link_that_no_longer_overlaps(self):
        self.redraw()
        rows = redraw_boundary.retire_redrawn([self.pair], self.conn)
        self.assertEqual(rows[0]["result"], "retired")
        retired = self.conn.execute(
            "select retired_at from public.place_relationships where id = %s", (self.pair,)
        ).fetchone()["retired_at"]
        self.assertIsNotNone(retired)

    def test_retire_redrawn_keeps_a_link_that_still_overlaps(self):
        rows = redraw_boundary.retire_redrawn([self.pair], self.conn)
        self.assertEqual(rows[0]["result"], "still overlaps: decide by hand")
        self.assertEqual(rows[0]["share_of_smaller"], 1.0)

    def test_the_tanzania_file_names_its_redrawn_links(self):
        self.assertEqual(len(redraw_boundary.redrawn_links("TZA")), 3)


# The base class's own tests run in their own file.
for _name in dir(overlap_review.OverlapReviewLocalTest):
    if _name.startswith("test_") and _name not in RedrawBoundaryLocalTest.__dict__:
        setattr(RedrawBoundaryLocalTest, _name, None)


if __name__ == "__main__":
    unittest.main()
