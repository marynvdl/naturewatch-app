#!/usr/bin/env python3
"""Redraw an out-of-date boundary (Management Units task 05, decision record 26).

  cut PLACE_ID WITHOUT_ID
        Read-only. The current boundary of PLACE_ID with the current boundary of
        WITHOUT_ID cut out, as Selous without Nyerere. Writes
        redraw_<place id>.geojson, and prints its area, point count, the
        boundary it was cut from, and what still overlaps.
  submit PLACE_ID FILE --source ID [--derived-from BOUNDARY_ID] [--url URL]
        As the admin ADMIN_USER_ID, in one transaction: submit_boundary with the
        source, then approve_boundary. A WDPCA cut names source wdpca and the
        WDPCA boundary it was cut from. Any other source needs a licence in
        sources. Prints the new boundary's id.
  retire-redrawn ISO3
        As the admin, for each redrawn decision in area_role_rules/<iso3>.json:
        measures the link's two current boundaries, and retires the link when
        the overlap is below half of the smaller area. Prints each link's share.

Undo a redraw by submitting the superseded WDPCA shape again, with source wdpca
and derived from that boundary. The work directory is REDRAW_WORK_DIR. The
connection is the importer's: DATABASE_URL for the local database, or
SUPABASE_ACCESS_TOKEN for a short-lived hosted login role.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
RETIRE_BELOW = 0.5  # As derive_overlaps.py loads a pair: half of the smaller area.

CUT = """
with kept as (
  select b.id, b.geom, b.source_id from public.place_boundaries as b
  where b.place_id = %(place)s and b.is_current
), cut_out as (
  select b.geom from public.place_boundaries as b
  where b.place_id = %(without)s and b.is_current
), result as (
  select kept.id, kept.source_id,
    extensions.st_multi(extensions.st_collectionextract(
      extensions.st_makevalid(extensions.st_difference(kept.geom, cut_out.geom)), 3
    )) as geom,
    cut_out.geom as removed
  from kept, cut_out
)
select id::text as boundary_id, source_id,
  extensions.st_asgeojson(geom, 7)::jsonb as shape,
  extensions.st_area(geom::extensions.geography, true) / 1e6 as area_km2,
  extensions.st_npoints(geom) as points,
  extensions.st_area(extensions.st_intersection(geom, removed)::extensions.geography, true)
    / 1e6 as overlap_km2
from result
"""
SHARES = """
select link.id::text as link_id, subject.name as a_name, object.name as b_name,
  extensions.st_area(extensions.st_intersection(a.geom, b.geom)::extensions.geography, true)
    / 1e6 as overlap_km2,
  least(a.area_km2, b.area_km2) as smaller_km2
from public.place_relationships as link
join public.places as subject on subject.id = link.subject_place_id
join public.places as object on object.id = link.object_place_id
join public.place_boundaries as a on a.place_id = link.subject_place_id and a.is_current
join public.place_boundaries as b on b.place_id = link.object_place_id and b.is_current
where link.id = %(link)s and link.retired_at is null
"""


def load_module(name: str):
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def work_dir() -> Path:
    path = Path(os.environ.get("REDRAW_WORK_DIR") or Path(tempfile.gettempdir()) / "redraw-work")
    path.mkdir(parents=True, exist_ok=True)
    return path


def as_admin(conn) -> str:
    admin_id = os.environ.get("ADMIN_USER_ID", "").strip()
    if not admin_id:
        raise SystemExit("set ADMIN_USER_ID to the admin's user id")
    claims = json.dumps({"sub": admin_id, "role": "authenticated"})
    conn.execute("select set_config('request.jwt.claims', %s, true)", (claims,))
    if not conn.execute("select public.has_role('admin') as ok").fetchone()["ok"]:
        raise SystemExit("ADMIN_USER_ID is not an admin")
    return admin_id


def cut(place_id: str, without_id: str, conn) -> dict:
    row = conn.execute(CUT, {"place": place_id, "without": without_id}).fetchone()
    if row is None:
        raise SystemExit("both places need a current boundary")
    path = work_dir() / f"redraw_{place_id}.geojson"
    path.write_text(json.dumps(row["shape"]) + "\n")
    result = {
        "file": str(path),
        "cut_from_boundary_id": row["boundary_id"],
        "cut_from_source": row["source_id"],
        "area_km2": round(row["area_km2"], 1),
        "points": row["points"],
        "overlap_left_km2": round(row["overlap_km2"], 3),
    }
    print(json.dumps(result, indent=2), flush=True)
    return result


def submit(place_id: str, shape: dict, source_id: str, conn, derived_from: str | None = None,
           url: str | None = None) -> str:
    """In the connection's open transaction: submit and approve as the admin."""
    as_admin(conn)
    boundary_id = conn.execute(
        "select public.submit_boundary(%s, %s::jsonb, %s, %s, %s)::text as id",
        (place_id, json.dumps(shape), url, derived_from, source_id),
    ).fetchone()["id"]
    conn.execute("select public.approve_boundary(%s)", (boundary_id,))
    return boundary_id


def redrawn_links(iso3: str) -> list[str]:
    rules = load_module("apply_area_rules").load_rules(iso3)
    return [entry["link"] for entry in rules.get("decisions", []) if entry["decision"] == "redrawn"]


def retire_redrawn(links: list[str], conn) -> list[dict]:
    """In the connection's open transaction: retire each link whose overlap is gone."""
    as_admin(conn)
    rows = []
    for link_id in links:
        row = conn.execute(SHARES, {"link": link_id}).fetchone()
        if row is None:
            rows.append({"link_id": link_id, "result": "already retired or missing"})
            continue
        share = row["overlap_km2"] / row["smaller_km2"] if row["smaller_km2"] else 0.0
        result = {"link_id": link_id, "a": row["a_name"], "b": row["b_name"],
                  "share_of_smaller": round(share, 4)}
        if share < RETIRE_BELOW:
            conn.execute(
                "select public.set_place_relationship(subject_place_id, relationship_type_id, "
                "object_place_id, 'retired') from public.place_relationships where id = %s",
                (link_id,),
            )
            result["result"] = "retired"
        else:
            result["result"] = "still overlaps: decide by hand"
        rows.append(result)
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    cut_args = commands.add_parser("cut")
    cut_args.add_argument("place_id")
    cut_args.add_argument("without_id")
    submit_args = commands.add_parser("submit")
    submit_args.add_argument("place_id")
    submit_args.add_argument("file")
    submit_args.add_argument("--source", required=True)
    submit_args.add_argument("--derived-from")
    submit_args.add_argument("--url")
    retire_args = commands.add_parser("retire-redrawn")
    retire_args.add_argument("iso3")
    args = parser.parse_args()

    conn = load_module("import_wdpa").open_connection()
    try:
        if args.command == "cut":
            cut(args.place_id, args.without_id, conn)
            conn.rollback()
        elif args.command == "submit":
            shape = json.loads(Path(args.file).read_text())
            boundary_id = submit(args.place_id, shape, args.source, conn,
                                 derived_from=args.derived_from, url=args.url)
            conn.commit()
            print(json.dumps({"boundary_id": boundary_id}), flush=True)
        else:
            rows = retire_redrawn(redrawn_links(args.iso3), conn)
            conn.commit()
            print(json.dumps(rows, indent=2), flush=True)
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
