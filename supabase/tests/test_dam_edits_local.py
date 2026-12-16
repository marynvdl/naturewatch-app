"""Dam edits and their admin RPCs, against the local database.

Each test runs in one transaction that is rolled back. Skipped when the local
database is not running.
"""

from __future__ import annotations

import importlib.util
import json
import unittest
import uuid
from pathlib import Path

import psycopg

_local = importlib.util.spec_from_file_location(
    "test_reconcile_local", Path(__file__).parent / "test_reconcile_local.py"
)
test_reconcile_local = importlib.util.module_from_spec(_local)
_local.loader.exec_module(test_reconcile_local)
connect = test_reconcile_local.connect

# Ids no real dam has, so the tests also pass on a database with the dams loaded.
DAM = "osm:w999999999991"
BARE = "osm:w999999999992"
LINK = "https://example.org/dam"


class DamEditsLocalTest(unittest.TestCase):
    def setUp(self):
        self.conn = connect()
        if self.conn.execute("select to_regclass('public.dam_edits') as t").fetchone()["t"] is None:
            self.conn.close()
            self.skipTest("the dam edits migration is not applied")
        self.admin = self.user()
        self.other = self.user()
        self.conn.execute(
            "insert into public.user_roles (user_id, role) values (%s, 'admin')", (self.admin,)
        )
        self.conn.execute(
            "insert into public.dams (dam_id, name, before_year, year_source, year_url, barrier) "
            "values (%s, 'Zqx Dam', 1985, 'global-dam-watch', 'https://example.org/gdw', 'full')",
            (DAM,),
        )

    def tearDown(self):
        self.conn.rollback()
        self.conn.close()

    def user(self) -> str:
        user_id = str(uuid.uuid4())
        self.conn.execute(
            "insert into auth.users (id, aud, role, email) "
            "values (%s, 'authenticated', 'authenticated', %s)",
            (user_id, f"{user_id}@example.test"),
        )
        return user_id

    def call(self, sql: str, args: tuple = (), user_id: str | None = "admin"):
        user_id = self.admin if user_id == "admin" else user_id
        claims = json.dumps({"sub": user_id, "role": "authenticated"}) if user_id else ""
        self.conn.execute("select set_config('request.jwt.claims', %s, true)", (claims,))
        self.conn.execute(f"set local role {'authenticated' if user_id else 'anon'}")
        rows = self.conn.execute(sql, args).fetchall()
        self.conn.execute("reset role")
        return rows

    def submit(self, field="since", value="2020", source=LINK, note=None, dam=DAM,
               approve=False, shown="full", user_id: str | None = "admin") -> str:
        return self.call(
            "select public.submit_dam_edit(%s, %s, %s, %s, %s, 30.5, -25.1, %s, %s)::text as id",
            (dam, field, value, source, note, shown, approve),
            user_id,
        )[0]["id"]

    def review(self, edit: str, status: str, note: str | None = None, user_id="admin"):
        self.call("select public.review_dam_edit(%s, %s, %s)", (edit, status, note), user_id)

    def dam(self, dam: str = DAM):
        return self.conn.execute(
            "select since, before_year, year_source, year_url, barrier from public.dams "
            "where dam_id = %s", (dam,)
        ).fetchone()

    def edit(self, edit: str):
        return self.conn.execute("select * from public.dam_edits where id = %s", (edit,)).fetchone()

    def approved(self) -> list[dict]:
        rows = self.call("select public.approved_dam_edits() as edits", user_id=None)[0]["edits"]
        return [row for row in rows if row["dam_id"] in (DAM, BARE)]

    def raises(self, error, fn, *args, **kwargs):
        self.conn.execute("savepoint s")
        with self.assertRaises(error):
            fn(*args, **kwargs)
        self.conn.execute("rollback to savepoint s")
        self.conn.execute("reset role")

    def test_only_an_admin_edits_and_reads(self):
        edit = self.submit(note="Private note")
        for user in (None, self.other):
            self.raises(psycopg.errors.InsufficientPrivilege, self.submit, user_id=user)
            self.raises(psycopg.errors.InsufficientPrivilege, self.review, edit, "approved", user_id=user)
            self.raises(
                psycopg.errors.InsufficientPrivilege, self.call,
                "select * from public.admin_dam_edit_list(array['submitted'], 10, 0)", (), user,
            )
            self.raises(
                psycopg.errors.InsufficientPrivilege, self.call,
                "delete from public.dam_edits returning id", (), user,
            )
        self.raises(
            psycopg.errors.InsufficientPrivilege, self.call,
            "select * from public.dam_edits", (), None,
        )
        self.assertEqual(self.call("select * from public.dam_edits", user_id=self.other), [])
        # An admin also writes only through the functions.
        self.raises(
            psycopg.errors.InsufficientPrivilege, self.call,
            "update public.dam_edits set value = '1' returning id",
        )

    def test_the_values_an_edit_accepts(self):
        for value in ("0", "2101", "19a0", "", "-5", "3000"):
            self.raises(psycopg.errors.CheckViolation, self.submit, value=value)
        for value in ("1", "850", "1999", "2100", " 2020 "):
            self.submit(value=value)
        self.raises(psycopg.errors.CheckViolation, self.submit, "barrier", "weir")
        self.raises(psycopg.errors.CheckViolation, self.submit, "name", "Zqx")
        self.raises(psycopg.errors.CheckViolation, self.submit, dam="dam:1")
        # A year needs a link; a barrier a link or a note.
        self.raises(psycopg.errors.CheckViolation, self.submit, source=None, note="I know")
        self.raises(psycopg.errors.CheckViolation, self.submit, source="see the report")
        self.raises(psycopg.errors.CheckViolation, self.submit, source="javascript:alert(1)")
        self.raises(psycopg.errors.CheckViolation, self.submit, "barrier", "partial", None, None)
        self.submit("barrier", "partial", None, "Seen on imagery")

    def test_approve_and_set_back_a_year(self):
        before = self.dam()
        edit = self.submit()
        self.assertEqual(self.dam(), before)
        self.assertEqual(self.approved(), [])
        self.review(edit, "approved", "Checked")
        self.assertEqual(
            self.dam(),
            {"since": 2020, "before_year": None, "year_source": "nature-watch-checked",
             "year_url": LINK, "barrier": "full"},
        )
        stored = self.edit(edit)
        self.assertEqual(str(stored["reviewed_by"]), self.admin)
        self.assertEqual(stored["review_note"], "Checked")
        self.assertEqual(self.approved(), [{"dam_id": DAM, "field": "since", "value": "2020"}])
        self.raises(psycopg.errors.InvalidParameterValue, self.review, edit, "approved")
        self.review(edit, "submitted")
        self.assertEqual(self.dam(), before)
        self.assertIsNone(self.edit(edit)["replaced"])
        self.assertIsNone(self.edit(edit)["reviewed_at"])
        self.assertEqual(self.approved(), [])

    def test_reject_leaves_the_dam(self):
        before = self.dam()
        self.review(self.submit(), "rejected", "Wrong dam")
        self.assertEqual(self.dam(), before)

    def test_a_newer_approved_edit_replaces_the_older(self):
        before = self.dam()
        old = self.submit(value="2001", approve=True)
        new = self.submit(value="2002", approve=True)
        self.assertEqual(self.dam()["since"], 2002)
        self.assertEqual(self.edit(old)["review_status"], "rejected")
        self.assertEqual(self.edit(old)["review_note"], "Replaced by a newer edit")
        self.review(new, "rejected")
        self.assertEqual(self.dam(), before)

    def test_year_and_barrier_do_not_touch_each_other(self):
        year = self.submit(approve=True)
        barrier = self.submit("barrier", "partial", approve=True)
        self.assertEqual((self.dam()["since"], self.dam()["barrier"]), (2020, "partial"))
        self.review(year, "submitted")
        self.assertEqual((self.dam()["before_year"], self.dam()["barrier"]), (1985, "partial"))
        self.review(barrier, "submitted")
        self.assertEqual(self.dam()["barrier"], "full")

    def test_a_dam_without_a_row_gets_one_and_loses_it(self):
        for first, second in (("since", "barrier"), ("barrier", "since")):
            values = {"since": "2020", "barrier": "partial"}
            edits = {f: self.submit(f, values[f], dam=BARE, approve=True) for f in (first, second)}
            self.assertEqual((self.dam(BARE)["since"], self.dam(BARE)["barrier"]), (2020, "partial"))
            self.review(edits[first], "submitted")
            self.assertIsNotNone(self.dam(BARE))
            if first == "barrier":
                self.assertEqual(self.dam(BARE)["barrier"], "full")  # what its tile says
            self.review(edits[second], "submitted")
            self.assertIsNone(self.dam(BARE))

    def test_a_year_edit_keeps_the_barrier_of_the_tile(self):
        self.submit(dam=BARE, shown="offstream", approve=True)
        self.assertEqual(self.dam(BARE)["barrier"], "offstream")

    def test_the_list_gives_the_old_value(self):
        self.submit("barrier", "partial", dam=BARE, shown="offstream")
        self.submit(value="2020", approve=True)
        rows = self.call(
            "select * from public.admin_dam_edit_list(array['submitted', 'approved'], 1000, 0)"
        )
        by_dam = {row["dam_id"]: row for row in rows}
        self.assertEqual((by_dam[BARE]["name"], by_dam[BARE]["old_value"]), (None, "offstream"))
        self.assertEqual((by_dam[DAM]["name"], by_dam[DAM]["old_value"]), ("Zqx Dam", None))
        self.assertEqual(by_dam[DAM]["total_count"], len(rows))

    def test_the_public_read_has_no_note_link_or_person(self):
        self.submit(note="Private note", approve=True)
        for edit in self.approved():
            self.assertEqual(set(edit), {"dam_id", "field", "value"})

    def test_changes_are_audited(self):
        edit = self.submit(approve=True)
        actions = self.conn.execute(
            "select action from public.audit_log where table_name = 'dam_edits' and row_id = %s",
            (edit,),
        ).fetchall()
        self.assertGreaterEqual(len(actions), 2)


if __name__ == "__main__":
    unittest.main()
