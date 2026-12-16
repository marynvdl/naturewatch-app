"""The dams table, against the local database.

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running.
"""

from __future__ import annotations

import importlib.util
import unittest
from pathlib import Path

import psycopg

_local = importlib.util.spec_from_file_location(
    "test_reconcile_local", Path(__file__).parent / "test_reconcile_local.py"
)
test_reconcile_local = importlib.util.module_from_spec(_local)
_local.loader.exec_module(test_reconcile_local)
connect = test_reconcile_local.connect

# Ids no real dam has, so the tests also pass on a database with the dams loaded.
INSERT = (
    "insert into public.dams (dam_id, name, since, before_year, year_source, barrier) "
    "values (%s, %s, %s, %s, %s, %s)"
)


class DamsLocalTest(unittest.TestCase):
    def setUp(self):
        self.conn = connect()

    def tearDown(self):
        self.conn.rollback()
        self.conn.close()

    def as_role(self, role: str) -> None:
        self.conn.execute("select set_config('request.jwt.claims', '', true)")
        self.conn.execute(f"set local role {role}")

    def rejects(self, *row) -> None:
        self.conn.execute("savepoint s")
        with self.assertRaises(psycopg.errors.CheckViolation):
            self.conn.execute(INSERT, row)
        self.conn.execute("rollback to savepoint s")

    def test_anyone_reads_a_dam(self):
        self.conn.execute(INSERT, ("gdw:999999991", "Zqx Dam", 1937, None, "dws-registered-dams", "full"))
        self.as_role("anon")
        row = self.conn.execute(
            "select d.since, s.title from public.dams d join public.sources s on s.id = d.year_source "
            "where dam_id = 'gdw:999999991'"
        ).fetchone()
        self.assertEqual(row["since"], 1937)
        self.assertEqual(row["title"], "List of Registered Dams, July 2025")

    def test_nobody_but_the_owner_writes(self):
        for role in ("anon", "authenticated"):
            self.conn.execute("savepoint s")
            self.as_role(role)
            with self.assertRaises(psycopg.errors.InsufficientPrivilege):
                self.conn.execute(INSERT, ("osm:w1", None, None, None, None, "unknown"))
            self.conn.execute("rollback to savepoint s")

    def test_the_rules_shared_by_every_dam(self):
        self.rejects("dam:1", None, None, None, None, "full")  # id format
        self.rejects("osm:1", None, None, None, None, "full")  # osm id needs n, w or r
        self.rejects("gdw:999999992", None, 1990, 1985, "global-dam-watch", "full")  # one year only
        self.rejects("gdw:999999993", None, 1990, None, None, "full")  # a year needs its source
        self.rejects("gdw:999999994", None, None, None, None, "weir")  # barrier values
        self.conn.execute(INSERT, ("gdw:999999995", None, None, 1985, "global-dam-watch", "offstream"))
        self.conn.execute(INSERT, ("osm:r999999999996", None, None, None, None, "partial"))

    def test_every_year_source_has_a_licence_or_says_none(self):
        rows = self.conn.execute(
            "select id, licence_id from public.sources where id in "
            "('global-dam-watch', 'openstreetmap', 'dws-registered-dams', 'usace-nid', 'nve-dams', 'wikidata')"
        ).fetchall()
        licences = {row["id"]: row["licence_id"] for row in rows}
        self.assertEqual(
            licences,
            {
                "global-dam-watch": "cc-by-4.0",
                "openstreetmap": "odbl-1.0",
                "dws-registered-dams": None,
                "usace-nid": "public-domain",
                "nve-dams": "nlod-1.0",
                "wikidata": "cc0-1.0",
            },
        )


if __name__ == "__main__":
    unittest.main()
