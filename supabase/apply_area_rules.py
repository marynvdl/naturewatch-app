#!/usr/bin/env python3
"""Set area roles in bulk from a rules file (Management Units tasks 04 and 05).

  report ISO3   Read-only. Works through the rules in
                supabase/area_role_rules/<iso3>.json against the country's
                proposed overlaps links between published conservation areas,
                and writes what it would decide: area_rules_<iso3>.csv, one row
                per link, and area_rules_<iso3>.json, the counts.
  apply ISO3    Makes the same decisions again from the live data, and stops
                unless they match the last report's CSV. Then, in one
                transaction and as the admin ADMIN_USER_ID, it calls
                review_overlap for each decided link in order. Any error rolls
                the whole run back. Writes area_rules_<iso3>_applied.csv.

The rules file:

  country       ISO3 code.
  min_share     The share of the additional designation that must lie inside
                the unit.
  exceptions    Link ids that no rule touches.
  decisions     Optional. Links decided by hand, applied first and in order,
                before any rule. Each has link, decision, place (the end it
                applies to), reason, and source (a URL, title and date). The
                decisions are keep, additional_designation, replaced (the place
                is hidden as replaced by the other end), and redrawn (the place
                gets a new boundary, so apply leaves the link for the check
                after the redraw). replaced and redrawn need a source.
  rules         In order, outer designations first. Each has a label, the
                unit's designations, and the additional designation's
                designations. Designations are matched ignoring case.

A rule applies to a link when one end has a unit designation, the other an
additional designation, and the share of the second inside the first is at least
min_share. When both orientations pass, the smaller area is added. The unit must
still be a management unit at that step, and an area that already holds an
additional designation is not added to another. Within a rule, the largest units
go first. After every rule, a link between two additional designations of the
same unit is kept: confirmed, with no role changed.

To undo a run, call review_overlap(link, 'undo') for the links in the applied
CSV, in reverse order, as the admin.

The work directory is AREA_RULES_WORK_DIR. The connection is the importer's:
DATABASE_URL for the local database, or SUPABASE_ACCESS_TOKEN for a short-lived
hosted login role.
"""

from __future__ import annotations

import csv
import importlib.util
import json
import os
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
RULES_DIR = HERE / "area_role_rules"

UNIT = "management_unit"
ADDITIONAL = "additional_designation"
KEEP = "keep"
REPLACED = "replaced"
REDRAWN = "redrawn"
BY_HAND = "By hand"
HAND_DECISIONS = (KEEP, ADDITIONAL, REPLACED, REDRAWN)
# Decisions apply does not send to review_overlap.
NOT_REVIEWED = (REDRAWN,)

REPORT_COLUMNS = (
    "order", "link_id", "decision", "added_place_id", "added_name", "unit_name", "rule", "note",
    "reason", "source",
    "a_place_id", "a_name", "a_designation", "a_area_km2", "a_share_inside_b",
    "b_place_id", "b_name", "b_designation", "b_area_km2", "b_share_inside_a",
)
# The columns apply compares with the live decisions.
DECISION_COLUMNS = ("link_id", "decision", "added_place_id")

# The proposed overlaps links of a country between published conservation areas.
# subject_coverage is the share of the subject inside the object.
COUNTRY_LINKS = """
select link.id::text as link_id,
  link.subject_place_id::text as a, link.object_place_id::text as b,
  link.subject_coverage as a_share, link.object_coverage as b_share
from public.place_relationships as link
join public.places as subject on subject.id = link.subject_place_id
join public.places as object on object.id = link.object_place_id
join public.conservation_area_details as subject_details
  on subject_details.place_id = link.subject_place_id
join public.conservation_area_details as object_details
  on object_details.place_id = link.object_place_id
where link.relationship_type_id = 'overlaps'
  and link.status = 'proposed'
  and link.retired_at is null
  and subject.publication_status = 'published'
  and object.publication_status = 'published'
  and (subject_details.iso3 && %(iso3)s or object_details.iso3 && %(iso3)s)
order by link.id
"""
PLACES = """
select place.id::text as place_id, place.name, place.area_role as role,
  details.designation, boundary.area_km2
from public.places as place
join public.conservation_area_details as details on details.place_id = place.id
join public.place_boundaries as boundary
  on boundary.place_id = place.id
  and boundary.is_current
where place.id = any(%(ids)s::uuid[])
"""


def load_import_wdpa():
    spec = importlib.util.spec_from_file_location("import_wdpa", HERE / "import_wdpa.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def work_dir() -> Path:
    path = Path(
        os.environ.get("AREA_RULES_WORK_DIR") or Path(tempfile.gettempdir()) / "area-rules-work"
    )
    path.mkdir(parents=True, exist_ok=True)
    return path


def load_rules(iso3: str, rules_dir: Path = RULES_DIR) -> dict:
    path = rules_dir / f"{iso3.lower()}.json"
    if not path.exists():
        raise SystemExit(f"no rules file: {path}")
    rules = json.loads(path.read_text())
    if rules.get("country", "").upper() != iso3.upper():
        raise SystemExit(f"{path} is for {rules.get('country')}, not {iso3}")
    return rules


def norm(designation: str | None) -> str:
    return " ".join((designation or "").lower().split())


# --- Decisions ----------------------------------------------------------------------


def check_decision(entry: dict) -> None:
    """Refuse a hand decision that lacks what it needs."""
    decision = entry.get("decision")
    if decision not in HAND_DECISIONS:
        raise ValueError(f"link {entry.get('link')}: the decision must be one of {HAND_DECISIONS}")
    if not str(entry.get("reason") or "").strip():
        raise ValueError(f"link {entry.get('link')}: a decision needs a reason")
    if decision in (REPLACED, REDRAWN) and not str(entry.get("source") or "").strip():
        raise ValueError(f"link {entry.get('link')}: {decision} needs a source")
    if decision != KEEP and not entry.get("place"):
        raise ValueError(f"link {entry.get('link')}: {decision} needs the place it applies to")


def decide(links: list[dict], places: dict[str, dict], rules: dict) -> list[dict]:
    """One row per link, in the order to apply. A pure function of its inputs.

    Each link has link_id, a, b, a_share (a inside b) and b_share (b inside a).
    Each place has name, designation, area_km2 and role.
    """
    min_share = float(rules["min_share"])
    exceptions = set(rules.get("exceptions", []))
    roles = {place_id: place["role"] for place_id, place in places.items()}
    units_of: dict[str, set[str]] = {}  # additional designation -> its units
    hosts: set[str] = set()  # units that hold an additional designation
    rows = {link["link_id"]: {"link": link, "decision": "", "added": None, "unit": None,
                              "rule": "", "note": "", "reason": "", "source": ""}
            for link in links}
    order: list[str] = []

    # Hand decisions first, in the file's order.
    for entry in rules.get("decisions", []):
        check_decision(entry)
        link_id = entry["link"]
        if link_id not in rows:
            raise ValueError(f"link {link_id} is not a proposed link of {rules['country']}")
        if link_id in exceptions:
            raise ValueError(f"link {link_id} is both an exception and a decision")
        row = rows[link_id]
        if row["decision"]:
            raise ValueError(f"link {link_id} is decided twice")
        link = row["link"]
        decision = entry["decision"]
        place = entry.get("place")
        if place and place not in (link["a"], link["b"]):
            raise ValueError(f"link {link_id}: the place must be one end of the link")
        other = (link["b"] if place == link["a"] else link["a"]) if place else None
        if decision in (ADDITIONAL, REPLACED) and roles.get(other) != UNIT:
            raise ValueError(f"link {link_id}: the other end must be a management unit")
        if decision == ADDITIONAL:
            roles[place] = ADDITIONAL
            units_of.setdefault(place, set()).add(other)
            hosts.add(other)
        elif decision == REPLACED:
            roles[place] = REPLACED
        row.update(decision=decision, added=place if decision != KEEP else None,
                   unit=other if decision in (ADDITIONAL, REPLACED) else None,
                   rule=BY_HAND, reason=entry["reason"], source=entry.get("source", ""))
        order.append(link_id)

    def share(link: dict, inner: str) -> float:
        return float((link["a_share"] if inner == link["a"] else link["b_share"]) or 0.0)

    for rule in rules["rules"]:
        unit_names = {norm(d) for d in rule["units"]}
        added_names = {norm(d) for d in rule["additional"]}
        candidates = []
        for link in links:
            row = rows[link["link_id"]]
            if row["decision"] or link["link_id"] in exceptions:
                continue
            fits = []
            for inner, outer in ((link["a"], link["b"]), (link["b"], link["a"])):
                if (norm(places[inner]["designation"]) in added_names
                        and norm(places[outer]["designation"]) in unit_names):
                    if share(link, inner) >= min_share:
                        fits.append((inner, outer))
                    elif not row["note"]:
                        row["note"] = "below the minimum share"
            if not fits:
                continue
            # Both ways round: the smaller area is added.
            inner, outer = min(fits, key=lambda pair: (places[pair[0]]["area_km2"] or 0.0, pair[0]))
            candidates.append((link, inner, outer))
        # The largest units first, so the outermost area claims what lies inside it.
        candidates.sort(key=lambda c: (-(places[c[2]]["area_km2"] or 0.0), c[0]["link_id"]))
        for link, inner, outer in candidates:
            row = rows[link["link_id"]]
            if roles.get(outer) != UNIT:
                row["note"] = "the outer area is not a management unit"
                continue
            if roles.get(inner) == REPLACED:
                row["note"] = "the inner area is replaced"
                continue
            if inner in hosts:
                row["note"] = "the inner area holds additional designations"
                continue
            roles[inner] = ADDITIONAL
            units_of.setdefault(inner, set()).add(outer)
            hosts.add(outer)
            row.update(decision=ADDITIONAL, added=inner, unit=outer, rule=rule["label"], note="")
            order.append(link["link_id"])

    # Two additional designations of the same unit keep their link.
    for link in links:
        row = rows[link["link_id"]]
        if row["decision"] or link["link_id"] in exceptions:
            continue
        shared = units_of.get(link["a"], set()) & units_of.get(link["b"], set())
        if shared:
            row.update(decision=KEEP, rule="Both additional designations of one unit",
                       unit=min(shared), note="")
            order.append(link["link_id"])

    for link in links:
        row = rows[link["link_id"]]
        if link["link_id"] in exceptions:
            row["note"] = "exception"
        elif not row["decision"] and not row["note"]:
            row["note"] = "no rule"
    undecided = [link["link_id"] for link in links if not rows[link["link_id"]]["decision"]]
    return [as_report_row(i, rows[link_id], places) for i, link_id in enumerate(order + undecided, 1)]


def as_report_row(order: int, row: dict, places: dict[str, dict]) -> dict:
    link = row["link"]
    a, b = places[link["a"]], places[link["b"]]
    added = places[row["added"]] if row["added"] else None
    return {
        "order": order if row["decision"] else "",
        "link_id": link["link_id"],
        "decision": row["decision"],
        "added_place_id": row["added"] or "",
        "added_name": added["name"] if added else "",
        "unit_name": places[row["unit"]]["name"] if row["unit"] else "",
        "rule": row["rule"],
        "note": row["note"],
        "reason": row["reason"],
        "source": row["source"],
        "a_place_id": link["a"], "a_name": a["name"], "a_designation": a["designation"],
        "a_area_km2": round(a["area_km2"] or 0.0, 2),
        "a_share_inside_b": round(float(link["a_share"] or 0.0), 4),
        "b_place_id": link["b"], "b_name": b["name"], "b_designation": b["designation"],
        "b_area_km2": round(b["area_km2"] or 0.0, 2),
        "b_share_inside_a": round(float(link["b_share"] or 0.0), 4),
    }


def summarise(iso3: str, rows: list[dict], rules: dict) -> dict:
    by_rule: dict[str, int] = {}
    by_decision = {ADDITIONAL: 0, KEEP: 0, REPLACED: 0, REDRAWN: 0, "undecided": 0}
    by_note: dict[str, int] = {}
    uncovered: dict[str, int] = {}
    units: dict[str, list[str]] = {}
    replaced: list[dict] = []
    redrawn: set[str] = set()
    for row in rows:
        if row["decision"]:
            by_decision[row["decision"]] += 1
            by_rule[row["rule"]] = by_rule.get(row["rule"], 0) + 1
        else:
            by_decision["undecided"] += 1
            by_note[row["note"]] = by_note.get(row["note"], 0) + 1
            pair = " / ".join(sorted((row["a_designation"] or "", row["b_designation"] or "")))
            uncovered[pair] = uncovered.get(pair, 0) + 1
        if row["decision"] == ADDITIONAL:
            units.setdefault(row["unit_name"], []).append(row["added_name"])
        if row["decision"] == REPLACED:
            replaced.append({"place": row["added_name"], "by": row["unit_name"],
                             "source": row["source"]})
        if row["decision"] == REDRAWN:
            redrawn.add(row["added_name"])
    return {
        "country": iso3,
        "min_share": rules["min_share"],
        "links": len(rows),
        "by_decision": by_decision,
        "by_rule": by_rule,
        "undecided_by_reason": by_note,
        "undecided_by_designation_pair": dict(sorted(uncovered.items(), key=lambda kv: -kv[1])),
        "new_additional_designations": len(
            {r["added_place_id"] for r in rows if r["decision"] == ADDITIONAL}
        ),
        "units": {name: sorted(names) for name, names in sorted(units.items())},
        "replaced": replaced,
        "redrawn": sorted(redrawn),
    }


# --- Database -----------------------------------------------------------------------


def fetch(conn, iso3: str) -> tuple[list[dict], dict[str, dict]]:
    with conn.cursor() as cur:
        cur.execute(COUNTRY_LINKS, {"iso3": [iso3]})
        links = [dict(row) for row in cur.fetchall()]
        ids = sorted({link["a"] for link in links} | {link["b"] for link in links})
        cur.execute(PLACES, {"ids": ids})
        places = {row["place_id"]: dict(row) for row in cur.fetchall()}
    return links, places


def write_csv(path: Path, rows: list[dict], columns=REPORT_COLUMNS) -> None:
    with path.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def decisions_of(rows: list[dict]) -> list[tuple]:
    return [tuple(str(row[c]) for c in DECISION_COLUMNS) for row in rows if row["decision"]]


def report(iso3: str, conn=None, rules: dict | None = None) -> dict:
    iso3 = iso3.upper()
    rules = rules or load_rules(iso3)
    own = conn is None
    conn = conn or load_import_wdpa().open_connection()
    try:
        links, places = fetch(conn, iso3)
    finally:
        if own:
            conn.close()
    rows = decide(links, places, rules)
    work = work_dir()
    write_csv(work / f"area_rules_{iso3.lower()}.csv", rows)
    summary = summarise(iso3, rows, rules)
    (work / f"area_rules_{iso3.lower()}.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({k: v for k, v in summary.items() if k != "units"}, indent=2), flush=True)
    return summary


def apply_decisions(conn, rows: list[dict], admin_id: str) -> None:
    """In the connection's open transaction, as the admin: review_overlap per row."""
    claims = json.dumps({"sub": admin_id, "role": "authenticated"})
    conn.execute("select set_config('request.jwt.claims', %s, true)", (claims,))
    if not conn.execute("select public.has_role('admin') as ok").fetchone()["ok"]:
        raise SystemExit("ADMIN_USER_ID is not an admin")
    for row in rows:
        if not row["decision"] or row["decision"] in NOT_REVIEWED:
            continue
        status = conn.execute(
            "select public.review_overlap(%s, %s, %s) as status",
            (row["link_id"], row["decision"], row["added_place_id"] or None),
        ).fetchone()["status"]
        if status != "confirmed":
            raise RuntimeError(f"link {row['link_id']} is {status}, not confirmed")


def apply(iso3: str, conn=None, rules: dict | None = None, commit: bool = True) -> dict:
    """commit=False leaves the transaction open, for a test to roll back."""
    iso3 = iso3.upper()
    admin_id = os.environ.get("ADMIN_USER_ID", "").strip()
    if not admin_id:
        raise SystemExit("set ADMIN_USER_ID to the admin's user id")
    rules = rules or load_rules(iso3)
    work = work_dir()
    reported = work / f"area_rules_{iso3.lower()}.csv"
    if not reported.exists():
        raise SystemExit(f"run report {iso3} first: {reported} is missing")
    with reported.open(newline="") as handle:
        last = decisions_of(list(csv.DictReader(handle)))
    own = conn is None
    conn = conn or load_import_wdpa().open_connection()
    try:
        links, places = fetch(conn, iso3)
        rows = decide(links, places, rules)
        if decisions_of(rows) != last:
            conn.rollback()
            raise SystemExit("the decisions differ from the last report: run report again and read it")
        try:
            apply_decisions(conn, rows, admin_id)
        except BaseException:
            conn.rollback()
            raise
        if commit:
            conn.commit()
    finally:
        if own:
            conn.close()
    done = [row for row in rows if row["decision"] and row["decision"] not in NOT_REVIEWED]
    write_csv(work / f"area_rules_{iso3.lower()}_applied.csv", done)
    counts = {
        decision: sum(1 for row in done if row["decision"] == decision)
        for decision in (ADDITIONAL, KEEP, REPLACED)
    }
    print(json.dumps({"country": iso3, "applied": counts}, indent=2), flush=True)
    return counts


def main() -> None:
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "report":
        report(args[1])
    elif len(args) == 2 and args[0] == "apply":
        apply(args[1])
    else:
        raise SystemExit("usage: apply_area_rules.py report ISO3 | apply ISO3")


if __name__ == "__main__":
    main()
