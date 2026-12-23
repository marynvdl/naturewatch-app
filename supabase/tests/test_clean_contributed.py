"""Cleaning contributed boundary files, without a database (Central African Units task 01)."""

from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

import shapely
from shapely.geometry import Polygon, box

_spec = importlib.util.spec_from_file_location(
    "clean_contributed", Path(__file__).resolve().parents[1] / "clean_contributed.py"
)
cc = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = cc
_spec.loader.exec_module(cc)

KM = 1000.0


class Repair(unittest.TestCase):
    def test_a_bow_tie_becomes_valid_with_its_area_kept(self):
        bow_tie = Polygon([(0, 0), (10 * KM, 10 * KM), (10 * KM, 0), (0, 10 * KM), (0, 0)])
        self.assertFalse(bow_tie.is_valid)
        fixed, parts, holes = cc.repair(bow_tie)
        self.assertTrue(fixed.is_valid)
        self.assertAlmostEqual(fixed.area, 50 * KM * KM, delta=1.0)
        self.assertEqual((parts, holes), (0, 0))

    def test_small_parts_and_holes_are_dropped(self):
        shape = shapely.union_all([
            box(0, 0, 10 * KM, 10 * KM).difference(box(5 * KM, 5 * KM, 5 * KM + 20, 5 * KM + 20)),
            box(20 * KM, 0, 20 * KM + 50, 50),
        ])
        fixed, parts, holes = cc.repair(shape)
        self.assertEqual((parts, holes), (1, 1))
        self.assertEqual(len(fixed.interiors), 0)


class Coverage(unittest.TestCase):
    def test_a_300_m_gap_closes_and_an_800_m_gap_stays(self):
        left = box(0, 0, 10 * KM, 10 * KM)
        near = box(10 * KM + 300, 0, 20 * KM, 10 * KM)
        far = box(20 * KM + 800, 0, 30 * KM, 10 * KM)
        out = cc.clean_coverage([left, near, far])
        self.assertTrue(out[0].touches(out[1]) or out[0].intersection(out[1]).length > 0)
        self.assertAlmostEqual(out[0].union(out[1]).area, 20 * KM * 10 * KM, delta=1.0)
        self.assertGreater(out[1].distance(out[2]), 700)

    def test_an_overlap_goes_to_one_neighbour(self):
        a = box(0, 0, 10 * KM, 10 * KM)
        b = box(9.5 * KM, 0, 20 * KM, 10 * KM)  # a 0.5 km x 10 km overlap, 5 km²
        out = cc.clean_coverage([a, b])
        self.assertLess(out[0].intersection(out[1]).area, 1.0)
        self.assertAlmostEqual(out[0].area + out[1].area, 200 * KM * KM, delta=1.0)
        self.assertTrue(shapely.coverage_is_valid(out))

    def test_a_space_holder_between_two_units_keeps_its_place(self):
        a = box(0, 0, 10 * KM, 10 * KM)
        corridor = box(10 * KM + 100, 0, 10 * KM + 400, 10 * KM)
        b = box(10 * KM + 500, 0, 20 * KM, 10 * KM)
        out = cc.clean_coverage([a, b, corridor])
        # Each unit takes at most its 100 m gap to the holder; the holder keeps its 300 m strip.
        self.assertLessEqual(out[0].area, 101 * KM * KM + 1)
        self.assertLessEqual(out[1].area, 96 * KM * KM + 1)
        self.assertGreaterEqual(out[2].area, 300 * 10 * KM - 1)

    def test_the_border_follows_the_more_carefully_drawn_edge(self):
        # A river traced every 50 m, swinging 300 m either side of a coarse straight edge: the
        # river unit keeps its shape, the coarse unit takes the gaps and gives up the overlaps.
        import math
        river = [(20 * KM + 300 * math.sin(y / KM), y) for y in range(0, int(10 * KM) + 1, 50)]
        careful = Polygon(river + [(25 * KM, 10 * KM), (25 * KM, 0)])
        coarse = box(0, 0, 20 * KM, 10 * KM)
        out = cc.clean_coverage([coarse, careful])
        self.assertAlmostEqual(out[1].area, careful.area, delta=0.001 * careful.area)
        self.assertAlmostEqual(out[0].area, box(0, 0, 25 * KM, 10 * KM).area - careful.area,
                               delta=0.001 * careful.area)
        self.assertLess(out[0].intersection(out[1]).area, 1.0)

    def test_a_narrow_part_of_one_unit_is_not_collapsed(self):
        # A 300 m wide arm of one unit beside its neighbour stays with it.
        arm = shapely.union_all([box(0, 0, 10 * KM, 10 * KM), box(10 * KM, 0, 10 * KM + 300, 30 * KM)])
        other = box(10 * KM + 300, 10 * KM, 20 * KM, 30 * KM)
        out = cc.clean_coverage([arm, other])
        self.assertAlmostEqual(out[0].area, arm.area, delta=0.001 * arm.area)

    def test_widest_counts_a_sliver_by_its_width(self):
        sliver = box(0, 0, 200, 20 * KM)
        self.assertAlmostEqual(cc.widest([sliver]), 200, delta=2)


class Names(unittest.TestCase):
    def test_names_drop_the_prefix_area_and_descriptions(self):
        cases = [
            ("ZCV-60-Obo_Mbomou_74038ha", "ZCV", "Obo – Mbomou (ZCV 60)"),
            ("SDC-36_Chasse-au-trophée-36-Trois-Rivières_580123ha", "SDC", "Trois-Rivières (SDC 36)"),
            ("PPP-WCS_SDC-31-Ouadda_Népi_544476ha", "SDC", "Ouadda – Népi (SDC 31)"),
            ("ZCV-4-5-Belakoutou_Ongongo-Yata_76935ha", "ZCV", "Belakoutou – Ongongo-Yata (ZCV 4-5)"),
            ("ZCV-Birao-Sud_Varangolo", "ZCV", "Birao-Sud – Varangolo"),
            ("ZCV-52-53_Djéma_Sud-Est_60853ha", "ZCV", "Djéma – Sud-Est (ZCV 52-53)"),
            ("Parc-National-Chinko_2430000ha", "PN", "Chinko"),
            ("PPP-WCS_Parc-National-Manovo-Gounda_1923114ha", "PN", "Manovo-Gounda"),
            ("PPP-WCS_Réserve-de-Faune-de-L'Aouk-Aoukale", "RF", "Aouk-Aoukale"),
            ("DFC-Rivière-Mbomou_Uele-Mbokou-Guigo_pêche-communautaire_21419ha", "DFC",
             "Rivière-Mbomou – Uele-Mbokou-Guigo"),
            ("DFC-Ndolo-Mbari_Zone-de-Conservation-et-Tourisme_Secteur-fermé-à-la-chasse-et-à-tout-autre-"
             "prélèvement-de-ressources-naturelles_67240ha", "DFC", "Ndolo-Mbari"),
            ("Réserve de Faune Lkame-Liango-Loba", "NU-RF", "Likame-Liango-Loba"),
        ]
        for source, kind, expected in cases:
            with self.subTest(source=source):
                self.assertEqual(cc.proposed_name(source, kind), expected)

    def test_two_units_with_one_name_keep_their_area(self):
        rows = [
            {"name": "Obo – Lili (ZCV 61)", "designation": "Community Hunting Zone", "source_km2": 481.7},
            {"name": "Obo – Lili (ZCV 61)", "designation": "Community Hunting Zone", "source_km2": 55.8},
            {"name": "Likame-Liango-Loba", "designation": "National Park", "source_km2": 3151},
            {"name": "Likame-Liango-Loba", "designation": "Faunal Reserve", "source_km2": 3137},
        ]
        cc.unique_names(rows)
        self.assertEqual(rows[0]["name"], "Obo – Lili (ZCV 61, 482 km²)")
        self.assertEqual(rows[1]["name"], "Obo – Lili (ZCV 61, 56 km²)")
        self.assertEqual(rows[2]["name"], "Likame-Liango-Loba")


KML = """<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>doc</name>
<Folder><name>SDAT</name>
 <Folder><name>RF_Réserves-de-faune</name>
  <Placemark><name>PPP-WCS_Réserve-de-Faune-de-L'Aouk-Aoukale</name>
   <MultiGeometry><Polygon><outerBoundaryIs><LinearRing><coordinates>
    21,9,0 21.1,9,0 21.1,9.1,0 21,9.1,0 21,9,0
   </coordinates></LinearRing></outerBoundaryIs></Polygon></MultiGeometry></Placemark>
 </Folder>
 <Folder><name>ZTB_Zone-de-transhumance</name>
  <Folder><name>PPP-WCS_ZTB_Zone</name>
   <Placemark><name>Zone-de-Transhumance</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
    22,9 22.1,9 22.1,9.1 22,9
   </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>
  </Folder>
 </Folder>
 <Folder><name>Couloir-pour-le-bétail</name>
  <Placemark><name>Couloir</name><LineString><coordinates>21,9 22,9</coordinates></LineString></Placemark>
 </Folder>
</Folder></Document></kml>
"""


class ReadKml(unittest.TestCase):
    def test_folders_give_the_kind_and_a_multigeometry_is_read(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "chinko.kml"
            path.write_text(KML, encoding="utf-8")
            features = cc.read(path)
        kinds = {f["source_name"]: f["kind"] for f in features}
        self.assertEqual(kinds, {
            "PPP-WCS_Réserve-de-Faune-de-L'Aouk-Aoukale": "RF",
            "Zone-de-Transhumance": "ZTB",
            "Couloir": "corridor",
        })
        aouk = features[0]
        self.assertEqual(aouk["geometry"].geom_type, "Polygon")
        self.assertEqual(aouk["record_id"], "chinko.kml#2.0")
        self.assertEqual(features[2]["geometry"].geom_type, "LineString")


class Decisions(unittest.TestCase):
    def feature(self, source_name, kind):
        return {"record_id": "x#1", "source_name": source_name, "kind": kind}

    def test_a_matched_park_keeps_its_place_and_status(self):
        row = cc.decision_for("chinko", self.feature("Parc-National-Chinko_2430000ha", "PN"))
        self.assertEqual(row["decision"], "new_boundary")
        self.assertEqual(row["place_id"], "45905169-301a-4373-82ef-cd476ef5f6dc")
        self.assertIsNone(row["legal_status"])
        self.assertEqual((row["designation"], row["designation_fr"]), ("National Park", "Parc national"))

    def test_a_new_chinko_unit_is_proposed(self):
        row = cc.decision_for("chinko", self.feature("ZCV-60-Obo_Mbomou_74038ha", "ZCV"))
        self.assertEqual(row["decision"], "new_place")
        self.assertEqual((row["legal_status"], row["status_year"]), ("Proposed", 2026))
        self.assertEqual(row["designation"], "Community Hunting Zone")
        self.assertEqual(row["designation_fr"], "Zone cynégétique villageoise")

    def test_manovo_gounda_is_designated_and_recognised(self):
        row = cc.decision_for("chinko", self.feature("PPP-WCS_Parc-National-Manovo-Gounda_1923114ha", "PN"))
        self.assertEqual((row["decision"], row["legal_status"]), ("new_place", "Designated"))
        self.assertEqual(row["recognised_by"], "86162abc-e54f-4049-9ba2-9434aa050062")

    def test_nord_ubangi_parks_are_proposed_and_the_rest_designated_in_2008(self):
        park = cc.decision_for("nordubangi", self.feature("Parc National Kambe-Eredika", "NU-PN"))
        domain = cc.decision_for("nordubangi", self.feature("Domaine de Chasse Kambe-Eredika", "NU-DC"))
        self.assertEqual((park["legal_status"], park["iso3"]), ("Proposed", ["COD"]))
        self.assertEqual((domain["legal_status"], domain["status_year"], domain["designation"]),
                         ("Designated", 2008, "Hunting Domain"))


class Run(unittest.TestCase):
    def test_a_small_geojson_set_writes_every_output(self):
        features = [
            {"type": "Feature", "properties": {"Short Name": f"Parc National Test {i}", "Type": "Parc National"},
             "geometry": shapely.geometry.mapping(box(21 + i * 0.1, 3, 21.1 + i * 0.1 - 0.002, 3.1))}
            for i in range(2)
        ]
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            path = work / "nordubangi.geojson"
            path.write_text(json.dumps({"type": "FeatureCollection", "features": features}), encoding="utf-8")
            result = cc.run_clean("nordubangi", path, work)
            match = json.loads((work / "match" / "nordubangi.json").read_text(encoding="utf-8"))
            self.assertTrue((work / "cleaned" / "nordubangi.geojson").exists())
            self.assertTrue((work / "report" / "nordubangi.tsv").exists())
        self.assertTrue(result["checks"]["all_valid"])
        self.assertTrue(result["checks"]["no_overlaps"])
        decisions = [u["decision"] for u in match["units"]]
        self.assertEqual(decisions, ["new_place", "new_place", "replaced"])
        self.assertEqual(len(match["units"][2]["replaced_by"]), 2)


if __name__ == "__main__":
    unittest.main()
