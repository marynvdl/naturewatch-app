"""load_contributed.py load, links, load-links and replace, against the local database
(Central African Units task 02).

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
_spec = importlib.util.spec_from_file_location("load_contributed", ROOT / "load_contributed.py")
load_contributed = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = load_contributed
_spec.loader.exec_module(load_contributed)

SOURCE = "ssd-nuf-nord-ubangi"


def box(west, south, east, north) -> dict:
    return {"type": "Polygon", "coordinates": [[
        [west, south], [east, south], [east, north], [west, north], [west, south]]]}


def wkt(west, south, east, north) -> str:
    return (f"MULTIPOLYGON((({west} {south}, {east} {south}, {east} {north}, "
            f"{west} {north}, {west} {south})))")


def unit(record, decision, name, designation="Hunting Domain", **extra) -> dict:
    return {"record_id": record, "decision": decision, "place_id": None, "name": name,
            "designation": designation, "designation_fr": "Domaine de chasse",
            "iucn_category": "VI", "iso3": ["COD"], "legal_status": "Designated",
            "status_year": 2008, "source_name": f"Zqx {record}", **extra}


class LoadContributedLocalTest(overlap_review.OverlapReviewLocalTest):
    def setUp(self):
        super().setUp()
        if self.conn.execute(
            "select 1 from public.sources where id = %s", (SOURCE,)
        ).fetchone() is None:
            self.conn.close()
            self.skipTest("the contributed sources migration is not applied")
        # Far from the base class's places, at 30 E.
        self.old = self.located("Zqx Old Reserve", wkt(120, -25, 120.4, -24.8))
        self.hidden = self.located("Zqx Hidden", wkt(121, -25, 121.4, -24.8))
        self.whs = self.located("Zqx Heritage", wkt(122, -25, 122.1, -24.8), "world_heritage_site")
        self.eco = self.located("Zqx Ecoregion", wkt(119, -26, 124, -24), "ecoregion")
        self.stale = self.link(self.old, "located_in", self.eco, 1.0, 0.01)
        self.match = {"units": [
            unit("t#1", "new_boundary", "Zqx Renamed", "National Park", place_id=self.old),
            unit("t#2", "new_place", "Zqx Big Unit"),
            unit("t#3", "new_place", "Zqx Small Unit"),
            unit("t#4", "new_place", "Zqx Park", "National Park", recognised_by=self.whs),
            {"decision": "replaced", "place_id": self.hidden, "name": "Zqx Hidden",
             "replaced_by": ["t#2", "t#3"]},
        ]}
        self.shapes = {
            "t#1": box(120, -25, 120.45, -24.8),
            "t#2": box(121, -25, 121.3, -24.8),
            "t#3": box(121.3, -25, 121.4, -24.8),
            "t#4": box(122, -25, 122.2, -24.8),
        }
        self.work = tempfile.TemporaryDirectory()
        self.env = os.environ.get("ADMIN_USER_ID")
        os.environ["ADMIN_USER_ID"] = self.admin

    def tearDown(self):
        if self.env is None:
            os.environ.pop("ADMIN_USER_ID", None)
        else:
            os.environ["ADMIN_USER_ID"] = self.env
        self.work.cleanup()
        super().tearDown()

    def located(self, name, shape, place_type="conservation_area") -> str:
        if place_type == "ecoregion":
            place_id = self.conn.execute(
                "insert into public.places (name, place_type_id, publication_status) "
                "values (%s, 'ecoregion', 'published') returning id::text as id", (name,)
            ).fetchone()["id"]
            self.conn.execute(
                "insert into public.place_boundaries (place_id, version_number, geom, source_id, "
                "source_release_id, review_status, is_current) values (%s, 1, "
                "extensions.ST_GeomFromText(%s, 4326), 'wdpca', %s, 'approved', true)",
                (place_id, shape, self.release))
            return place_id
        place_id, _ = self.place(name, place_type)
        self.conn.execute(
            "update public.place_boundaries set geom = extensions.ST_GeomFromText(%s, 4326)"
            "::extensions.geometry(MultiPolygon, 4326) where place_id = %s and is_current",
            (shape, place_id))
        if place_type == "conservation_area":
            self.conn.execute("update public.conservation_area_details set designation = "
                              "'Faunal Reserve' where place_id = %s", (place_id,))
        return place_id

    def run_all(self) -> dict:
        work = Path(self.work.name)
        load_contributed.load("nordubangi", self.conn, self.match, self.shapes)
        load_contributed.links("nordubangi", self.conn, self.match, work)
        load_contributed.load_links("nordubangi", self.conn, self.match, work)
        load_contributed.replace("nordubangi", self.conn, self.match)
        return load_contributed.place_of_record(self.conn, "nordubangi", self.match)

    def status_of(self, subject, kind, obj) -> str | None:
        row = self.conn.execute(
            "select status from public.place_relationships where subject_place_id = %s "
            "and relationship_type_id = %s and object_place_id = %s and retired_at is null",
            (subject, kind, obj)).fetchone()
        return row and row["status"]

    def test_load_adds_places_and_a_new_boundary(self):
        counts = load_contributed.load("nordubangi", self.conn, self.match, self.shapes)
        self.assertEqual(counts, {"new_place": 3, "new_boundary": 1, "skipped": 0})
        place_of = load_contributed.place_of_record(self.conn, "nordubangi", self.match)
        row = self.conn.execute(
            "select p.name, p.publication_status, p.area_role, d.designation, d.iucn_category, "
            "d.legal_status, d.status_year, d.realm, d.source_id, d.source_attributes, "
            "b.version_number, b.qc_status, b.review_status "
            "from public.places as p join public.conservation_area_details as d on d.place_id = p.id "
            "join public.place_boundaries as b on b.place_id = p.id and b.is_current where p.id = %s",
            (place_of["t#2"],)).fetchone()
        self.assertEqual(
            (row["name"], row["publication_status"], row["area_role"], row["designation"],
             row["iucn_category"], row["legal_status"], row["status_year"], row["realm"],
             row["source_id"], row["version_number"], row["qc_status"], row["review_status"]),
            ("Zqx Big Unit", "published", "management_unit", "Hunting Domain", "VI", "Designated",
             2008, "Terrestrial", SOURCE, 1, "unchecked", "approved"))
        self.assertEqual(row["source_attributes"]["designation_fr"], "Domaine de chasse")
        self.assertEqual(place_of["t#1"], self.old)
        versions = self.conn.execute(
            "select version_number, is_current, source_id, source_record_id "
            "from public.place_boundaries where place_id = %s order by version_number",
            (self.old,)).fetchall()
        self.assertEqual([(v["is_current"], v["source_id"], v["source_record_id"]) for v in versions],
                         [(False, "wdpca", None), (True, SOURCE, "t#1")])
        curation = self.conn.execute(
            "select display_name, designation from public.place_curations where place_id = %s",
            (self.old,)).fetchone()
        self.assertEqual((curation["display_name"], curation["designation"]),
                         ("Zqx Renamed", "National Park"))

    def test_a_second_load_changes_nothing(self):
        load_contributed.load("nordubangi", self.conn, self.match, self.shapes)
        counts = load_contributed.load("nordubangi", self.conn, self.match, self.shapes)
        self.assertEqual(counts, {"new_place": 0, "new_boundary": 0, "skipped": 4})

    def test_an_unlicensed_source_is_refused(self):
        self.conn.execute("update public.sources set licence_id = null where id = %s", (SOURCE,))
        with self.assertRaises(self.errors.InvalidParameterValue):
            load_contributed.load("nordubangi", self.conn, self.match, self.shapes)

    def test_links_and_replace(self):
        place_of = self.run_all()
        big, small, park = place_of["t#2"], place_of["t#3"], place_of["t#4"]
        # The stale ecoregion link of the old boundary is retired, and a new one confirmed.
        retired = self.conn.execute("select retired_at from public.place_relationships where id = %s",
                                    (self.stale,)).fetchone()["retired_at"]
        self.assertIsNotNone(retired)
        for place in (self.old, big, small, park):
            self.assertEqual(self.status_of(place, "located_in", self.eco), "confirmed")
        # Half the park lies in the heritage site: below 75%, confirmed because the file names it.
        self.assertEqual(self.status_of(self.whs, "recognises", park), "confirmed")
        # The hidden place goes, named after the larger unit; the other link is kept.
        hidden = self.conn.execute(
            "select publication_status, withdrawal_reason from public.places where id = %s",
            (self.hidden,)).fetchone()
        self.assertEqual((hidden["publication_status"], hidden["withdrawal_reason"]),
                         ("withdrawn", "Replaced by Zqx Big Unit"))
        for unit_id in (big, small):
            a, b = sorted((self.hidden, unit_id))
            self.assertEqual(self.status_of(a, "overlaps", b), "confirmed")
        # The small unit is 25% of the hidden place, below the 50% share, but its pair loads.
        self.assertEqual(
            self.conn.execute("select count(*) as n from public.place_relationships where "
                              "relationship_type_id = 'overlaps' and retired_at is null and %s in "
                              "(subject_place_id, object_place_id)", (self.hidden,)).fetchone()["n"], 2)

    def test_a_second_replace_changes_nothing(self):
        self.run_all()
        results = load_contributed.replace("nordubangi", self.conn, self.match)
        self.assertEqual(results, [{"place": "Zqx Hidden", "result": "already withdrawn"}])

    def test_the_match_files_load(self):
        for set_name in load_contributed.SOURCES:
            match = load_contributed.read_match(set_name)
            units = load_contributed.loaded_units(match)
            self.assertTrue(all(u["designation"] and u["iso3"] for u in units))
            self.assertTrue(all(u["name"] for u in units if u["decision"] == "new_place"))


# The base class's own tests run in their own file.
for _name in dir(overlap_review.OverlapReviewLocalTest):
    if _name.startswith("test_") and _name not in LoadContributedLocalTest.__dict__:
        setattr(LoadContributedLocalTest, _name, None)


if __name__ == "__main__":
    unittest.main()
