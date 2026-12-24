#!/usr/bin/env python3
"""Load the contributed Central African units (Central African Units task 02).

Reads the confirmed match file supabase/contributed/<set>.json and the cleaned shapes
cleaned/<set>.geojson of clean_contributed.py, from CONTRIBUTED_WORK_DIR. SET is
nordubangi or chinko.

  load SET       As the admin ADMIN_USER_ID, in one transaction. A new_place unit
                 becomes a published conservation area with its details and a
                 version 1 boundary from the set's source. A new_boundary unit is
                 submitted and approved on its place, and its name and designation
                 are curated where they differ. A record id that already has a
                 boundary from the source is skipped.
  links SET      Read-only. For the set's places, the overlaps with other published
                 conservation areas, the recognitions, and the ecoregions in the
                 set's box, computed on this machine in EPSG:6933, at 1% of either
                 place. Writes links_<set>.tsv in the work directory.
  load-links SET As the admin, in one transaction. Retires the active derived links
                 of the set's places that name an old boundary, inserts the links as
                 derived and proposed (overlaps at a larger share of 50%, and the
                 replaced pairs at any share), then confirms these links at the
                 shares in use: recognises at 75% of the park, located_in at 10%,
                 and the recognition the match file names.
  replace SET    As the admin, in one transaction. Hides each replaced place with
                 review_overlap 'replaced' on its link with the unit that shares the
                 most area, and keeps the links with its other units.

Then run check_boundaries.py measure --unchecked and load --unchecked. The connection
is the importer's: DATABASE_URL for the local database, or SUPABASE_ACCESS_TOKEN for a
short-lived hosted login role.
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
MATCH_DIR = HERE / "contributed"
SOURCES = {"nordubangi": "ssd-nuf-nord-ubangi", "chinko": "car-sdat-2026"}
MARGIN_DEG = 0.5
MIN_SHARE = 0.01
OVERLAPS_SHARE = 0.5  # As the hosted overlaps were loaded.
RECOGNISES_SHARE = 0.75  # Of the park: a badge.
LOCATED_IN_SHARE = 0.10  # Of the park: an ecoregion tag.
LINK_COLUMNS = ("kind", "subject_place_id", "object_place_id", "subject_boundary_id",
                "object_boundary_id", "intersection_km2", "subject_coverage", "object_coverage")

SET_PLACES = """
select b.place_id::text as place_id, b.id::text as boundary_id, b.source_record_id as record_id,
  extensions.st_asbinary(b.geom) as wkb
from public.place_boundaries as b
where b.is_current and b.source_id = %(source)s and b.source_record_id = any(%(records)s)
"""
IN_BOX = """
select places.id::text as place_id, b.id::text as boundary_id, places.place_type_id,
  place_types.place_category_id as category, extensions.st_asbinary(b.geom) as wkb
from public.places
join public.place_types on place_types.id = places.place_type_id
join public.place_boundaries as b on b.place_id = places.id and b.is_current
where places.publication_status = 'published'
  and (places.place_type_id in ('conservation_area', 'ecoregion')
       or place_types.place_category_id = 'recognition')
  and b.bbox_east >= %(west)s and b.bbox_west <= %(east)s
  and b.bbox_north >= %(south)s and b.bbox_south <= %(north)s
  and places.id <> all(%(skip)s::uuid[])
"""
STALE_LINKS = """
select r.subject_place_id::text as subject, r.relationship_type_id as kind,
  r.object_place_id::text as object
from public.place_relationships as r
where r.origin = 'derived' and r.retired_at is null
  and (
    (r.subject_place_id = any(%(places)s::uuid[]) and not exists (
      select 1 from public.place_boundaries as b
      where b.id = r.subject_boundary_id and b.is_current))
    or (r.object_place_id = any(%(places)s::uuid[]) and not exists (
      select 1 from public.place_boundaries as b
      where b.id = r.object_boundary_id and b.is_current))
  )
"""
CONFIRM = """
update public.place_relationships as r
set status = 'confirmed', reviewed_by = %(admin)s
where r.origin = 'derived' and r.status = 'proposed' and r.retired_at is null
  and (
    (r.relationship_type_id = 'recognises' and r.object_place_id = any(%(places)s::uuid[])
      and (r.object_coverage >= %(recognises)s
           or (r.subject_place_id, r.object_place_id) in (
             select * from unnest(%(named_by)s::uuid[], %(named)s::uuid[]))))
    or (r.relationship_type_id = 'located_in' and r.subject_place_id = any(%(places)s::uuid[])
      and r.subject_coverage >= %(located_in)s)
  )
"""
REPLACED_LINKS = """
select r.id::text as link_id, r.status,
  case when r.subject_place_id = %(hidden)s then r.object_place_id
    else r.subject_place_id end::text as unit_id,
  case when r.subject_place_id = %(hidden)s then r.subject_coverage
    else r.object_coverage end * hidden_boundary.area_km2 as shared_km2
from public.place_relationships as r
join public.place_boundaries as hidden_boundary
  on hidden_boundary.place_id = %(hidden)s and hidden_boundary.is_current
where r.relationship_type_id = 'overlaps' and r.retired_at is null
  and %(hidden)s in (r.subject_place_id, r.object_place_id)
  and (case when r.subject_place_id = %(hidden)s then r.object_place_id
    else r.subject_place_id end) = any(%(units)s::uuid[])
"""


def load_module(name: str):
    if name in sys.modules:
        return sys.modules[name]
    spec = importlib.util.spec_from_file_location(name, HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def work_dir() -> Path:
    path = Path(os.environ.get("CONTRIBUTED_WORK_DIR") or Path(tempfile.gettempdir()) / "contributed-work")
    path.mkdir(parents=True, exist_ok=True)
    return path


def read_match(set_name: str, match_dir: Path = MATCH_DIR) -> dict:
    if set_name not in SOURCES:
        raise SystemExit(f"SET must be one of {', '.join(SOURCES)}")
    return json.loads((match_dir / f"{set_name}.json").read_text())


def read_shapes(set_name: str, work: Path | None = None) -> dict[str, dict]:
    path = (work or work_dir()) / "cleaned" / f"{set_name}.geojson"
    features = json.loads(path.read_text())["features"]
    return {f["properties"]["record_id"]: f["geometry"] for f in features}


def loaded_units(match: dict) -> list[dict]:
    return [u for u in match["units"] if u["decision"] in ("new_place", "new_boundary")]


def as_admin(conn) -> str:
    return load_module("redraw_boundary").as_admin(conn)


# --- load -------------------------------------------------------------------------------


def insert_place(conn, unit: dict, shape: dict, source: str, admin: str) -> str:
    place_id = conn.execute(
        "insert into public.places (name, place_type_id, publication_status, area_role) "
        "values (%s, 'conservation_area', 'published', 'management_unit') returning id::text as id",
        (unit["name"],),
    ).fetchone()["id"]
    conn.execute(
        """
        insert into public.conservation_area_details (
          place_id, protection_kind, designation, designation_type, legal_status, status_year,
          iucn_category, iso3, realm, source_id, source_record_id, source_attributes
        ) values (%s, 'protected_area', %s, 'national', %s, %s, %s, %s, 'Terrestrial', %s, %s, %s)
        """,
        (place_id, unit["designation"], unit["legal_status"], unit["status_year"],
         unit["iucn_category"], unit["iso3"], source, unit["record_id"],
         json.dumps({"designation_fr": unit["designation_fr"], "source_name": unit["source_name"]})),
    )
    conn.execute(
        """
        insert into public.place_boundaries (
          place_id, version_number, geom, source_id, source_record_id, review_status, is_current,
          submitted_by, reviewed_by, reviewed_at
        ) values (
          %s, 1,
          extensions.st_multi(extensions.st_force2d(
            extensions.st_setsrid(extensions.st_geomfromgeojson(%s), 4326))),
          %s, %s, 'approved', true, %s, %s, now()
        )
        """,
        (place_id, json.dumps(shape), source, unit["record_id"], admin, admin),
    )
    return place_id


def replace_boundary(conn, unit: dict, shape: dict, source: str) -> str:
    boundary_id = load_module("redraw_boundary").submit(unit["place_id"], shape, source, conn)
    conn.execute("update public.place_boundaries set source_record_id = %s where id = %s",
                 (unit["record_id"], boundary_id))
    row = conn.execute(
        "select p.name, d.designation from public.places as p "
        "join public.conservation_area_details as d on d.place_id = p.id where p.id = %s",
        (unit["place_id"],),
    ).fetchone()
    values = {}
    if unit.get("name") and unit["name"] != row["name"]:
        values["display_name"] = unit["name"]
    if unit["designation"] != row["designation"]:
        values["designation"] = unit["designation"]
    if values:
        conn.execute("select public.curate_place(%s, %s::jsonb)", (unit["place_id"], json.dumps(values)))
    return boundary_id


def load(set_name: str, conn, match: dict | None = None, shapes: dict | None = None) -> dict:
    """In the connection's open transaction."""
    match = match or read_match(set_name)
    shapes = shapes if shapes is not None else read_shapes(set_name)
    source = SOURCES[set_name]
    admin = as_admin(conn)
    done = {row["source_record_id"] for row in conn.execute(
        "select source_record_id from public.place_boundaries where source_id = %s", (source,))}
    counts = {"new_place": 0, "new_boundary": 0, "skipped": 0}
    for unit in loaded_units(match):
        if unit["record_id"] in done:
            counts["skipped"] += 1
            continue
        shape = shapes[unit["record_id"]]
        if unit["decision"] == "new_place":
            insert_place(conn, unit, shape, source, admin)
        else:
            replace_boundary(conn, unit, shape, source)
        counts[unit["decision"]] += 1
    print(json.dumps(counts), flush=True)
    return counts


# --- links ------------------------------------------------------------------------------


def set_places(conn, set_name: str, match: dict) -> list[dict]:
    records = [u["record_id"] for u in loaded_units(match)]
    rows = conn.execute(SET_PLACES, {"source": SOURCES[set_name], "records": records}).fetchall()
    return [dict(row) for row in rows]


def place_of_record(conn, set_name: str, match: dict) -> dict[str, str]:
    return {row["record_id"]: row["place_id"] for row in set_places(conn, set_name, match)}


def compute_links(places: list[dict], others: list[dict]) -> list[list[str]]:
    """Overlaps, recognises and located_in rows for the set's places, as LINK_COLUMNS."""
    import shapely

    derive_recognises = load_module("derive_recognises")
    eco = load_module("derive_ecoregion_links")
    project = eco.Projector()

    def shape(row):
        return project(derive_recognises.polygonal(shapely.from_wkb(bytes(row["wkb"]))))

    ecoregions = eco.Ecoregions([o for o in others if o["place_type_id"] == "ecoregion"], project)
    parks = [o for o in others if o["place_type_id"] != "ecoregion"]
    park_shapes = [shape(o) for o in parks]
    tree = shapely.STRtree(park_shapes)
    out = []
    for place in places:
        own = shape(place)
        own_area = shapely.area(own)
        for k in tree.query(own):
            other, other_shape = parks[k], park_shapes[k]
            shared = derive_recognises.shared_area(own, other_shape)
            other_area = shapely.area(other_shape)
            if shared <= 0 or not own_area or not other_area:
                continue
            own_share, other_share = min(shared / own_area, 1.0), min(shared / other_area, 1.0)
            if own_share < MIN_SHARE and other_share < MIN_SHARE:
                continue
            if other["category"] == "recognition":
                row = ["recognises", other["place_id"], place["place_id"], other["boundary_id"],
                       place["boundary_id"], shared, other_share, own_share]
            elif place["place_id"] < other["place_id"]:
                row = ["overlaps", place["place_id"], other["place_id"], place["boundary_id"],
                       other["boundary_id"], shared, own_share, other_share]
            else:
                row = ["overlaps", other["place_id"], place["place_id"], other["boundary_id"],
                       place["boundary_id"], shared, other_share, own_share]
            row[5] = f"{shared / 1e6:.4f}"
            row[6], row[7] = f"{row[6]:.6f}", f"{row[7]:.6f}"
            out.append(row)
        out.extend(["located_in", *row] for row in eco.links_for_park(place, ecoregions, project))
    return out


def links(set_name: str, conn, match: dict | None = None, work: Path | None = None) -> dict:
    """Read-only. Writes links_<set>.tsv."""
    import shapely

    match = match or read_match(set_name)
    places = set_places(conn, set_name, match)
    if not places:
        raise SystemExit("no place of this set is loaded; run load first")
    west, south, east, north = shapely.union_all(
        [shapely.box(*shapely.from_wkb(bytes(p["wkb"])).bounds) for p in places]).bounds
    others = conn.execute(IN_BOX, {
        "west": west - MARGIN_DEG, "south": south - MARGIN_DEG,
        "east": east + MARGIN_DEG, "north": north + MARGIN_DEG,
        "skip": [p["place_id"] for p in places],
    }).fetchall()
    rows = compute_links(places, [dict(o) for o in others])
    path = (work or work_dir()) / f"links_{set_name}.tsv"
    path.write_text("".join("\t".join(map(str, row)) + "\n" for row in rows))
    counts = {"places": len(places), "in_box": len(others), "file": str(path)}
    for kind in ("overlaps", "recognises", "located_in"):
        counts[kind] = sum(1 for row in rows if row[0] == kind)
    print(json.dumps(counts), flush=True)
    return counts


def replaced_pairs(match: dict, place_of: dict[str, str]) -> set[tuple[str, str]]:
    pairs = set()
    for row in match["units"]:
        if row["decision"] == "replaced":
            for record in row["replaced_by"]:
                pairs.add(tuple(sorted((row["place_id"], place_of[record]))))
    return pairs


def insert_links(conn, rows: list[list[str]], sql: str, params: dict | None = None) -> int:
    derive_recognises = load_module("derive_recognises")
    with conn.cursor() as cur:
        cur.execute(derive_recognises.CREATE_LOADED_LINKS)
        cur.execute("truncate loaded_links")
        with cur.copy(derive_recognises.COPY_LOADED_LINKS) as copy:
            for row in rows:
                copy.write_row(row[1:])
        cur.execute(sql, params or {})
        return cur.rowcount


def load_links(set_name: str, conn, match: dict | None = None, work: Path | None = None) -> dict:
    """In the connection's open transaction."""
    match = match or read_match(set_name)
    admin = as_admin(conn)
    place_of = place_of_record(conn, set_name, match)
    place_ids = list(place_of.values())
    retired = 0
    for link in conn.execute(STALE_LINKS, {"places": place_ids}).fetchall():
        conn.execute("select public.set_place_relationship(%s, %s, %s, 'retired')",
                     (link["subject"], link["kind"], link["object"]))
        retired += 1
    path = (work or work_dir()) / f"links_{set_name}.tsv"
    rows = [line.rstrip("\n").split("\t") for line in path.read_text().splitlines() if line]
    by_kind = {kind: [r for r in rows if r[0] == kind] for kind in ("overlaps", "recognises", "located_in")}
    pairs = replaced_pairs(match, place_of)
    overlaps_sql = load_module("derive_overlaps").INSERT_LOADED_LINKS
    inserted = {
        "overlaps": insert_links(conn, by_kind["overlaps"], overlaps_sql, {"share": OVERLAPS_SHARE})
        + insert_links(conn, [r for r in by_kind["overlaps"] if (r[1], r[2]) in pairs],
                       overlaps_sql, {"share": 0}),
        "recognises": insert_links(conn, by_kind["recognises"],
                                   load_module("derive_recognises").INSERT_LOADED_LINKS),
        "located_in": insert_links(conn, by_kind["located_in"],
                                   load_module("derive_ecoregion_links").INSERT_LOADED_LINKS),
    }
    named = [(u["recognised_by"], place_of[u["record_id"]])
             for u in loaded_units(match) if u.get("recognised_by")]
    confirmed = conn.execute(CONFIRM, {
        "admin": admin, "places": place_ids, "recognises": RECOGNISES_SHARE,
        "located_in": LOCATED_IN_SHARE, "named_by": [n[0] for n in named], "named": [n[1] for n in named],
    }).rowcount
    missing = [n for n in named if not conn.execute(
        "select 1 from public.place_relationships where subject_place_id = %s and object_place_id = %s "
        "and relationship_type_id = 'recognises' and status = 'confirmed' and retired_at is null", n
    ).fetchone()]
    if missing:
        raise RuntimeError(f"no recognises link to confirm for {missing}")
    result = {"retired": retired, "in_file": len(rows), "inserted": inserted, "confirmed": confirmed}
    print(json.dumps(result), flush=True)
    return result


# --- replace ----------------------------------------------------------------------------


def replace(set_name: str, conn, match: dict | None = None) -> list[dict]:
    """In the connection's open transaction."""
    match = match or read_match(set_name)
    as_admin(conn)
    place_of = place_of_record(conn, set_name, match)
    results = []
    for row in match["units"]:
        if row["decision"] != "replaced":
            continue
        hidden = row["place_id"]
        status = conn.execute("select publication_status from public.places where id = %s",
                              (hidden,)).fetchone()["publication_status"]
        if status != "published":
            results.append({"place": row["name"], "result": f"already {status}"})
            continue
        units = [place_of[record] for record in row["replaced_by"]]
        found = conn.execute(REPLACED_LINKS, {"hidden": hidden, "units": units}).fetchall()
        if not found:
            raise RuntimeError(f"{row['name']}: no overlap link with the units that replace it")
        found.sort(key=lambda link: link["shared_km2"], reverse=True)
        conn.execute("select public.review_overlap(%s, 'replaced', %s)", (found[0]["link_id"], hidden))
        for link in found[1:]:
            if link["status"] == "proposed":
                conn.execute("select public.review_overlap(%s, 'keep')", (link["link_id"],))
        reason = conn.execute("select withdrawal_reason from public.places where id = %s",
                              (hidden,)).fetchone()["withdrawal_reason"]
        linked = {link["unit_id"] for link in found}
        results.append({"place": row["name"], "result": reason, "kept_links": len(found) - 1,
                        "units_without_overlap": [u for u in units if u not in linked]})
    print(json.dumps(results, indent=2), flush=True)
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=("load", "links", "load-links", "replace"))
    parser.add_argument("set", choices=tuple(SOURCES))
    args = parser.parse_args()

    conn = load_module("import_wdpa").open_connection()
    try:
        if args.command == "links":
            links(args.set, conn)
            conn.rollback()
        else:
            {"load": load, "load-links": load_links, "replace": replace}[args.command](args.set, conn)
            conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()
