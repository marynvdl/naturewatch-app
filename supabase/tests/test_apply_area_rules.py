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
                         ("", "the outer area is not a management unit"))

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

    def test_a_scenic_area_in_a_park_is_added(self):
        # Added in task 06.
        rows, _ = self.decide([link("1", "nsa", "park", 0.95, 0.4)])
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"]), (ADDITIONAL, "nsa"))

    def test_no_rule(self):
        rows, _ = self.decide([link("1", "wild", "nsa", 0.95, 0.1),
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
            link("2", "wild", "nsa", 0.95, 0.1),
        ])
        summary = apply_area_rules.summarise("GBR", rows, self.rules)
        self.assertEqual(summary["by_decision"], {ADDITIONAL: 1, KEEP: 0, "replaced": 0, "redrawn": 0, "undecided": 1})
        self.assertEqual(summary["units"], {"Dartmoor": ["North Dartmoor"]})
        self.assertEqual(summary["undecided_by_designation_pair"],
                         {"National Scenic Area / Wildland reserve": 1})
        json.dumps(summary)


class HandDecisionsTest(unittest.TestCase):
    """Decisions by hand, before the rules, on places shaped like Tanzania's."""

    def setUp(self):
        self.places = {
            "kitulo": place("Kitulo", "National Park", 465),
            "living": place("Livingstone", "Forest Reserve", 239),
            "saadani": place("Saadani", "National Park", 1142),
            "zara": place("Zaraninge", "Forest Reserve", 170),
            "rungwa": place("Rungwa River G.C.A.", "Game Reserve", 3321),
            "gca": place("Rungwa River GCA", "Game controlled area", 3321),
            "rukwa": place("Rukwa", "Forest Reserve", 2187),
            "songa": place("Songa", "Forest Reserve", 372),
            "swaga": place("Swagaswaga", "Game Reserve", 888),
            "wala": place("Wala River", "Forest Reserve", 1592),
            "ugalla": place("Ugalla G.R. (N)", "Game Reserve", 5142),
            "selous": place("Selous", "Game Reserve", 41309),
            "nyerere": place("Nyerere", "National Park", 30911),
            "kilwa": place("Kilwa O.A.", "Open area", 6112),
            "rungo": place("Rungo", "Forest Reserve", 223),
        }
        self.rules = apply_area_rules.load_rules("TZA")
        self.rules = dict(self.rules, decisions=[])

    def decide(self, links, decisions=()):
        rules = dict(self.rules, decisions=list(decisions))
        rows = apply_area_rules.decide(links, self.places, rules)
        return {row["link_id"]: row for row in rows}, rows

    def test_a_decision_comes_before_the_rule(self):
        rows, ordered = self.decide(
            [link("1", "zara", "saadani", 0.98, 0.15), link("2", "living", "kitulo", 0.95, 0.49)],
            [{"link": "2", "decision": "replaced", "place": "living",
              "reason": "Gazetted into the park", "source": "Kitulo GMP"}],
        )
        self.assertEqual([r["link_id"] for r in ordered], ["2", "1"])
        self.assertEqual((rows["2"]["decision"], rows["2"]["added_place_id"], rows["2"]["unit_name"],
                          rows["2"]["rule"], rows["2"]["source"]),
                         ("replaced", "living", "Kitulo", "By hand", "Kitulo GMP"))
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"]), (ADDITIONAL, "zara"))

    def test_each_decision_kind(self):
        rows, _ = self.decide(
            [link("1", "nyerere", "selous", 0.76, 0.57), link("2", "gca", "rungwa", 1.0, 1.0),
             link("3", "kilwa", "rungo", 0.04, 1.0)],
            [{"link": "1", "decision": "redrawn", "place": "selous", "reason": "Cut", "source": "WDPCA"},
             {"link": "2", "decision": ADDITIONAL, "place": "gca", "reason": "Stricter"},
             {"link": "3", "decision": KEEP, "reason": "Both are units"}],
        )
        self.assertEqual([rows[i]["decision"] for i in "123"], ["redrawn", ADDITIONAL, KEEP])
        self.assertEqual(rows["2"]["unit_name"], "Rungwa River G.C.A.")
        self.assertEqual(rows["3"]["added_place_id"], "")

    def test_a_rule_hangs_from_a_hand_decision(self):
        # Rukwa joins the game reserve by rule, and keeps its link to the GCA
        # that a hand decision made an additional designation of the same reserve.
        rows, _ = self.decide(
            [link("1", "gca", "rungwa", 1.0, 1.0), link("2", "rukwa", "rungwa", 0.95, 0.62),
             link("3", "gca", "rukwa", 0.62, 0.95)],
            [{"link": "1", "decision": ADDITIONAL, "place": "gca", "reason": "Stricter"}],
        )
        self.assertEqual((rows["2"]["decision"], rows["2"]["added_place_id"]), (ADDITIONAL, "rukwa"))
        self.assertEqual(rows["3"]["decision"], KEEP)

    def test_a_forest_reserve_in_a_game_reserve(self):
        rows, _ = self.decide([link("1", "songa", "swaga", 0.82, 0.35),
                               link("2", "wala", "ugalla", 0.73, 0.23)])
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"]), (ADDITIONAL, "songa"))
        self.assertEqual((rows["2"]["decision"], rows["2"]["note"]), ("", "below the minimum share"))

    def test_a_replaced_place_is_not_added_by_a_rule(self):
        rows, _ = self.decide(
            [link("1", "living", "kitulo", 0.95, 0.49), link("2", "living", "swaga", 0.9, 0.2)],
            [{"link": "1", "decision": "replaced", "place": "living", "reason": "Gone", "source": "GMP"}],
        )
        self.assertEqual((rows["2"]["decision"], rows["2"]["note"]), ("", "the inner area is replaced"))

    def test_bad_decisions_are_refused(self):
        links = [link("1", "living", "kitulo", 0.95, 0.49)]
        bad = (
            {"link": "1", "decision": "replaced", "place": "living", "reason": "Gone"},
            {"link": "1", "decision": "replaced", "place": "living", "source": "GMP"},
            {"link": "1", "decision": "merged", "place": "living", "reason": "x", "source": "y"},
            {"link": "1", "decision": ADDITIONAL, "reason": "x"},
            {"link": "1", "decision": ADDITIONAL, "place": "zara", "reason": "x"},
            {"link": "9", "decision": KEEP, "reason": "x"},
        )
        for entry in bad:
            with self.subTest(entry=entry), self.assertRaises(ValueError):
                self.decide(links, [entry])
        with self.assertRaises(ValueError):
            self.decide(links, [{"link": "1", "decision": KEEP, "reason": "x"}] * 2)

    def test_the_summary_lists_replaced_and_redrawn(self):
        _, ordered = self.decide(
            [link("1", "living", "kitulo", 0.95, 0.49), link("2", "nyerere", "selous", 0.76, 0.57)],
            [{"link": "1", "decision": "replaced", "place": "living", "reason": "Gone", "source": "GMP"},
             {"link": "2", "decision": "redrawn", "place": "selous", "reason": "Cut", "source": "WDPCA"}],
        )
        summary = apply_area_rules.summarise("TZA", ordered, self.rules)
        self.assertEqual(summary["replaced"], [{"place": "Livingstone", "by": "Kitulo", "source": "GMP"}])
        self.assertEqual(summary["redrawn"], ["Selous"])
        self.assertEqual(summary["new_additional_designations"], 0)


class TzaFileTest(unittest.TestCase):
    """The committed decisions are well formed."""

    def test_every_decision_is_complete_and_once(self):
        rules = apply_area_rules.load_rules("TZA")
        seen = set()
        for entry in rules["decisions"]:
            apply_area_rules.check_decision(entry)
            self.assertNotIn(entry["link"], seen)
            seen.add(entry["link"])


class RulesFileTest(unittest.TestCase):
    def test_a_rules_file_for_another_country_is_refused(self):
        import tempfile

        with tempfile.TemporaryDirectory() as folder:
            Path(folder, "tza.json").write_text(json.dumps({"country": "GBR"}))
            with self.assertRaises(SystemExit):
                apply_area_rules.load_rules("TZA", Path(folder))


class OuterAndKeepRulesTest(unittest.TestCase):
    """A large zoning over units is added (task 06), and two real units keep their link."""

    def setUp(self):
        self.rules = {
            "country": "ZQX", "min_share": 0.75, "exceptions": [],
            "rules": [
                {"label": "Reserves in a park", "units": ["National Park"],
                 "additional": ["Reserve Forest"]},
                {"label": "Zoning over units", "added": "outer",
                 "units": ["Reserve Forest", "National Park"], "additional": ["Eco Sensitive Area"]},
                {"label": "Both are units", "keep": ["Game Management Area"],
                 "with": ["Reserve Forest"]},
            ],
        }
        self.places = {
            "esa": place("Ghats", "Eco Sensitive Area", 60000),
            "rf1": place("Forest One", "Reserve Forest", 80),
            "rf2": place("Forest Two", "reserve  forest", 40),
            "rf3": place("Forest Three", "Reserve Forest", 30),
            "park": place("Park", "National Park", 500),
            "gma": place("Hunting", "Game Management Area", 9000),
        }

    def decide(self, links):
        rows = apply_area_rules.decide(links, self.places, self.rules)
        return {row["link_id"]: row for row in rows}

    def test_the_outer_area_is_added_at_and_above_the_minimum_share(self):
        rows = self.decide([link("1", "rf1", "esa", 0.75, 0.001),
                            link("2", "esa", "rf2", 0.0005, 0.7499)])
        self.assertEqual((rows["1"]["decision"], rows["1"]["added_place_id"], rows["1"]["unit_name"]),
                         (ADDITIONAL, "esa", "Forest One"))
        self.assertEqual((rows["2"]["decision"], rows["2"]["note"]), ("", "below the minimum share"))

    def test_the_outer_area_hangs_from_several_units(self):
        rows = self.decide([link("1", "rf1", "esa", 1.0, 0.001),
                            link("2", "rf2", "esa", 0.9, 0.001)])
        self.assertEqual([rows[k]["added_place_id"] for k in ("1", "2")], ["esa", "esa"])
        self.assertEqual({rows[k]["unit_name"] for k in ("1", "2")}, {"Forest One", "Forest Two"})

    def test_a_unit_already_added_does_not_hold_the_outer_area(self):
        rows = self.decide([link("1", "rf3", "park", 1.0, 0.06),
                            link("2", "rf3", "esa", 1.0, 0.0005),
                            link("3", "park", "esa", 1.0, 0.01)])
        self.assertEqual(rows["1"]["added_place_id"], "rf3")
        self.assertEqual(rows["3"]["added_place_id"], "esa")
        # The forest and the zoning are both additional designations of the park.
        self.assertEqual((rows["2"]["decision"], rows["2"]["rule"]),
                         (KEEP, "Both additional designations of one unit"))

    def test_an_outer_area_that_holds_additional_designations_is_not_added(self):
        self.places["esa"] = place("Big Park", "National Park", 60000)
        self.rules["rules"][1]["additional"] = ["National Park"]
        self.rules["rules"][1]["units"] = ["Reserve Forest"]
        rows = self.decide([link("1", "rf1", "esa", 1.0, 0.001),
                            link("2", "rf2", "esa", 0.9, 0.001)])
        # The first rule adds both forests to the park, so the park stays a unit.
        self.assertEqual({rows[k]["added_place_id"] for k in ("1", "2")}, {"rf1", "rf2"})

    def test_an_area_that_already_holds_additional_designations_is_not_added(self):
        self.places["rf1"]["holds_additional"] = True
        rows = self.decide([link("1", "rf1", "park", 1.0, 0.1)])
        self.assertEqual((rows["1"]["decision"], rows["1"]["note"]),
                         ("", "the inner area holds additional designations"))

    def test_a_keep_rule_confirms_the_link_whatever_the_share(self):
        rows = self.decide([link("1", "rf1", "gma", 0.6, 0.01),
                            link("2", "gma", "rf2", 0.01, 1.0)])
        for key in ("1", "2"):
            self.assertEqual((rows[key]["decision"], rows[key]["added_place_id"], rows[key]["rule"]),
                             (KEEP, "", "Both are units"))


class FakeConn:
    def __init__(self, links, places):
        self.results = [links, places]

    def cursor(self):
        conn = self

        class Cursor:
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def execute(self, sql, params):
                self.rows = conn.results.pop(0)

            def fetchall(self):
                return self.rows

        return Cursor()


class BatchTest(unittest.TestCase):
    def test_a_link_across_two_countries_is_left_out(self):
        here = dict(link("1", "a", "b", 1.0, 0.1), a_iso3=["ZQX"], b_iso3=["ZQX", "ZQY"])
        across = dict(link("2", "a", "c", 1.0, 0.1), a_iso3=["ZQX"], b_iso3=["ZQY"])
        conn = FakeConn([here, across], [{"place_id": "a"}, {"place_id": "b"}])
        links, places, other = apply_area_rules.fetch(conn, "ZQX")
        self.assertEqual([l["link_id"] for l in links], ["1"])
        self.assertEqual((sorted(places), other), (["a", "b"], 1))

    def test_a_batch_name_or_codes(self):
        self.assertEqual(apply_area_rules.countries_of(["africa"]),
                         ("africa", ["MAR", "ZAF", "ZMB", "NGA", "ETH"]))
        self.assertEqual(apply_area_rules.countries_of(["mar", "ZAF"]), ("mar-zaf", ["MAR", "ZAF"]))

    def test_every_rules_file_is_well_formed(self):
        for path in sorted(apply_area_rules.RULES_DIR.glob("*.json")):
            if path.name == "batches.json":
                continue
            with self.subTest(path.name):
                rules = apply_area_rules.load_rules(path.stem)
                for rule in rules["rules"]:
                    self.assertTrue(rule["label"])
                    if "keep" in rule:
                        self.assertTrue(rule["keep"] and rule["with"])
                    else:
                        self.assertIn(rule.get("added", "inner"), ("inner", "outer"))
                        self.assertTrue(rule["units"] and rule["additional"])


if __name__ == "__main__":
    unittest.main()
