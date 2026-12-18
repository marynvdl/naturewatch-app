#!/usr/bin/env python3
"""Find WDPCA records that look out of date (Management Units task 03).

  report ISO3          Read-only. Each overlaps link, in any status, with a
                       published conservation area of the country on either side.
                       It gives both places' designation, status, year, mapped and
                       reported area, and the share each covers of the other, and
                       flags the signals below. Everything comes from WDPCA: the
                       current boundaries in the database, and STATUS, STATUS_YR
                       and REP_AREA from the importer's filtered file. Writes
                       stale_<iso3>.csv and stale_<iso3>.json.
  osm-coverage ISO3 ISO2
                       Read-only. Totals only: how many of the country's
                       conservation areas, by designation, have a matching
                       OpenStreetMap protected area in Overture base/land_use
                       (each holds half of the other), and how many OpenStreetMap
                       areas no place covers by half. It writes no list of
                       records, and nothing it finds is used to fix one (decision
                       record 26). ISO2 is the code Overture's country outline
                       uses. Writes osm_coverage_<iso3>.json.

Signals:
  newer_inside_older     The later-designated place lies mostly inside an older,
                         larger one, as Nyerere National Park (2019) lies in Selous
                         Game Reserve (1905). The report gives the older one's area
                         with the newer one cut out.
  mapped_far_from_reported
                         A place's mapped area differs from the area its country
                         reported (REP_AREA) by more than a share.
  proposed               Either place is only Proposed.
  near_duplicate         Each place has 90% or more of its area inside the other.

The work directory is STALE_WORK_DIR. The filtered file is read from
WDPA_WORK_DIR, as the importer builds it. The connection is the importer's:
DATABASE_URL for the local database, or SUPABASE_ACCESS_TOKEN for a short-lived
hosted login role. Shapes are measured in EPSG:6933, equal area, as
derive_recognises.py measures them.
"""

from __future__ import annotations

import csv
import importlib.util
import json
import os
import sys
import tempfile
import time
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "derive_recognises", Path(__file__).resolve().parent / "derive_recognises.py"
)
derive_recognises = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = derive_recognises
_spec.loader.exec_module(derive_recognises)
import_wdpa = derive_recognises.import_wdpa

# Thresholds, chosen from the counts at the values in SENSITIVITY.
NEWER_INSIDE_SHARE = 0.75
REPORTED_GAP = 0.25
NEAR_DUPLICATE_SHARE = 0.9
OSM_COVERED_SHARE = 0.5
SENSITIVITY = {
    "newer_inside_share": (0.5, 0.75, 0.9),
    "reported_gap": (0.1, 0.25, 0.5),
}
OSM_RELEASE = "2026-10-21.0"
OVERTURE = "s3://overturemaps-us-west-2/release/{release}/theme={theme}/type={type}/*.parquet"
OSM_MIN_KM2 = 10.0
SIGNALS = ("newer_inside_older", "mapped_far_from_reported", "proposed", "near_duplicate")
REPORT_COLUMNS = (
    "link_status",
    "a_place_id", "a_name", "a_designation", "a_status", "a_year",
    "a_area_km2", "a_reported_km2", "a_share_inside_b",
    "b_place_id", "b_name", "b_designation", "b_status", "b_year",
    "b_area_km2", "b_reported_km2", "b_share_inside_a",
    "older_without_newer_km2",
    "signals",
)

# The overlaps links of a country, in any status but retired, between published
# conservation areas.
COUNTRY_LINKS = """
select link.subject_place_id::text as a, link.object_place_id::text as b, link.status
from public.place_relationships as link
join public.places as subject on subject.id = link.subject_place_id
join public.places as object on object.id = link.object_place_id
join public.conservation_area_details as subject_details
  on subject_details.place_id = link.subject_place_id
join public.conservation_area_details as object_details
  on object_details.place_id = link.object_place_id
where link.relationship_type_id = 'overlaps'
  and link.retired_at is null
  and subject.publication_status = 'published'
  and object.publication_status = 'published'
  and (subject_details.iso3 && %(iso3)s or object_details.iso3 && %(iso3)s)
order by 1, 2
"""
# Published conservation areas by country or by id, with the current boundary
# in WKB and the SITE_PIDs.
PLACES = """
select place.id::text as place_id, place.name, details.designation,
  details.iso3, boundary.area_km2,
  extensions.st_asbinary(boundary.geom) as wkb,
  array(
    select ids.source_record_id
    from public.place_source_ids as ids
    where ids.place_id = place.id
      and ids.source_id = 'wdpca'
      and ids.id_kind = 'wdpa_site_pid'
      and ids.match_status = 'confirmed'
    order by ids.source_record_id
  ) as site_pids
from public.places as place
join public.conservation_area_details as details on details.place_id = place.id
join public.place_boundaries as boundary
  on boundary.place_id = place.id
  and boundary.is_current
where place.publication_status = 'published'
  and place.place_type_id = 'conservation_area'
  and (details.iso3 && %(iso3)s or place.id = any(%(ids)s::uuid[]))
"""


def work_dir() -> Path:
    path = Path(os.environ.get("STALE_WORK_DIR") or Path(tempfile.gettempdir()) / "stale-work")
    path.mkdir(parents=True, exist_ok=True)
    return path


# --- WDPCA attributes ---------------------------------------------------------


def file_attributes(wdpa_work: Path) -> dict[str, dict]:
    """STATUS, STATUS_YR and REP_AREA of every record in the filtered file, by
    SITE_PID."""
    import_wdpa.read_manifest(wdpa_work)
    columns = import_wdpa.COLUMNS
    status = columns.index("legal_status")
    year = columns.index("status_year")
    reported = columns.index("reported_area_km2")
    found: dict[str, dict] = {}
    for row in import_wdpa.read_rows(wdpa_work):
        found[row[0]] = {
            "status": row[status] or None,
            "year": int(row[year]) if row[year] else None,
            "reported_km2": float(row[reported]) if row[reported] else None,
        }
    return found


def place_attributes(site_pids: list[str], attributes: dict[str, dict]) -> dict:
    """A place's status and year are its lowest SITE_PID's, as the importer
    stores them. Its reported area is the sum over its SITE_PIDs."""
    rows = [attributes[pid] for pid in sorted(site_pids) if pid in attributes]
    if not rows:
        return {"status": None, "year": None, "reported_km2": None}
    reported = [row["reported_km2"] for row in rows if row["reported_km2"]]
    return {
        "status": rows[0]["status"],
        "year": rows[0]["year"],
        "reported_km2": sum(reported) if reported else None,
    }


# --- signals ------------------------------------------------------------------


def reported_gap(place: dict) -> float | None:
    """How far the mapped area is from the reported one, as a share of the
    reported area."""
    reported = place.get("reported_km2")
    if not reported or reported <= 0:
        return None
    return abs(place["area_km2"] - reported) / reported


def older_and_newer(a: dict, b: dict) -> tuple[str, str] | None:
    """Which of the two, 'a' or 'b', was designated first. None when a year is
    unknown or the years are equal."""
    if a.get("year") is None or b.get("year") is None or a["year"] == b["year"]:
        return None
    return ("a", "b") if a["year"] < b["year"] else ("b", "a")


def pair_signals(
    a: dict,
    b: dict,
    a_inside_b: float,
    b_inside_a: float,
    *,
    newer_inside_share: float = NEWER_INSIDE_SHARE,
    gap_share: float = REPORTED_GAP,
) -> list[str]:
    """The signals of one pair. a_inside_b is the share of a's area inside b."""
    found = []
    order = older_and_newer(a, b)
    if order is not None:
        older, newer = (a, b) if order == ("a", "b") else (b, a)
        newer_inside = b_inside_a if order == ("a", "b") else a_inside_b
        if newer_inside >= newer_inside_share and older["area_km2"] > newer["area_km2"]:
            found.append("newer_inside_older")
    gaps = [reported_gap(place) for place in (a, b)]
    if any(gap is not None and gap > gap_share for gap in gaps):
        found.append("mapped_far_from_reported")
    if "Proposed" in (a.get("status"), b.get("status")):
        found.append("proposed")
    if a_inside_b >= NEAR_DUPLICATE_SHARE and b_inside_a >= NEAR_DUPLICATE_SHARE:
        found.append("near_duplicate")
    return found


def older_without_newer(a: dict, b: dict, shared_km2: float) -> float | None:
    """The older place's area with the newer one cut out, from both WDPCA
    shapes."""
    order = older_and_newer(a, b)
    if order is None:
        return None
    older = a if order == ("a", "b") else b
    return max(older["area_km2"] - shared_km2, 0.0)


# --- report -------------------------------------------------------------------


def projector():
    import pyproj

    return pyproj.Transformer.from_crs(4326, 6933, always_xy=True).transform


def equal_area_shape(wkb: bytes, project):
    import numpy
    import shapely

    shape = shapely.from_wkb(bytes(wkb))
    if shape.is_empty:
        return shapely.Polygon()

    def to_equal_area(coords):
        x, y = project(coords[:, 0], coords[:, 1])
        return numpy.column_stack([x, y])

    return derive_recognises.polygonal(shapely.transform(shape, to_equal_area))


def fetch(conn, iso3: str) -> tuple[list[dict], dict[str, dict]]:
    with conn.cursor() as cur:
        cur.execute(COUNTRY_LINKS, {"iso3": [iso3]})
        links = cur.fetchall()
        ids = sorted({link["a"] for link in links} | {link["b"] for link in links})
        cur.execute(PLACES, {"iso3": [iso3], "ids": ids})
        places = {row["place_id"]: dict(row) for row in cur.fetchall()}
    conn.commit()
    return links, places


def report(iso3: str) -> dict:
    iso3 = iso3.upper()
    work = work_dir()
    attributes = file_attributes(import_wdpa.work_dir())
    conn = import_wdpa.open_connection()
    try:
        links, places = fetch(conn, iso3)
    finally:
        conn.close()
    project = projector()
    for place in places.values():
        place.update(place_attributes(place["site_pids"], attributes))
        place["shape"] = equal_area_shape(place.pop("wkb"), project)
    rows, measured = build_rows(links, places)
    path = work / f"stale_{iso3.lower()}.csv"
    with path.open("w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(REPORT_COLUMNS)
        writer.writerows([row[column] for column in REPORT_COLUMNS] for row in rows)
    summary = summarise(iso3, rows, measured, places)
    (work / f"stale_{iso3.lower()}.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps(summary, indent=2), flush=True)
    return summary


def build_rows(links: list[dict], places: dict[str, dict]) -> tuple[list[dict], list[tuple]]:
    """One report row per link, and the measures each row was flagged from."""
    rows = []
    measured = []
    for link in links:
        a, b = places.get(link["a"]), places.get(link["b"])
        if a is None or b is None:
            continue
        shared = derive_recognises.shared_area(a["shape"], b["shape"]) / 1e6
        a_area = a["shape"].area / 1e6
        b_area = b["shape"].area / 1e6
        a_inside_b = shared / a_area if a_area else 0.0
        b_inside_a = shared / b_area if b_area else 0.0
        signals = pair_signals(a, b, a_inside_b, b_inside_a)
        measured.append((a, b, a_inside_b, b_inside_a))
        cut = older_without_newer(a, b, shared) if "newer_inside_older" in signals else None
        row = {"link_status": link["status"], "signals": ";".join(signals)}
        for key, place, share in (("a", a, a_inside_b), ("b", b, b_inside_a)):
            other = "b" if key == "a" else "a"
            row.update({
                f"{key}_place_id": place["place_id"],
                f"{key}_name": place["name"],
                f"{key}_designation": place["designation"],
                f"{key}_status": place["status"] or "",
                f"{key}_year": place["year"] or "",
                f"{key}_area_km2": round(place["area_km2"], 2),
                f"{key}_reported_km2": "" if place["reported_km2"] is None
                else round(place["reported_km2"], 2),
                f"{key}_share_inside_{other}": round(share, 4),
            })
        row["older_without_newer_km2"] = "" if cut is None else round(cut, 2)
        rows.append(row)
    return rows, measured


def summarise(iso3: str, rows: list[dict], measured: list[tuple], places: dict) -> dict:
    by_signal = {signal: 0 for signal in SIGNALS}
    by_status: dict[str, int] = {}
    unexplained = 0
    for row in rows:
        signals = row["signals"].split(";") if row["signals"] else []
        for signal in signals:
            by_signal[signal] += 1
        if not signals:
            unexplained += 1
        by_status[row["link_status"]] = by_status.get(row["link_status"], 0) + 1
    sensitivity = {
        "newer_inside_share": {
            str(share): sum(
                "newer_inside_older" in pair_signals(*m, newer_inside_share=share) for m in measured
            )
            for share in SENSITIVITY["newer_inside_share"]
        },
        "reported_gap": {
            str(gap): sum(
                "mapped_far_from_reported" in pair_signals(*m, gap_share=gap) for m in measured
            )
            for gap in SENSITIVITY["reported_gap"]
        },
    }
    return {
        "iso3": iso3,
        "links": len(rows),
        "links_by_status": by_status,
        "pairs_by_signal": by_signal,
        "pairs_with_no_signal": unexplained,
        "places_read": len(places),
        "places_without_year": sum(place["year"] is None for place in places.values()),
        "thresholds": {
            "newer_inside_share": NEWER_INSIDE_SHARE,
            "reported_gap": REPORTED_GAP,
            "near_duplicate_share": NEAR_DUPLICATE_SHARE,
        },
        "pairs_flagged_at": sensitivity,
        "release": f"WDPCA {import_wdpa.PINNED_VERSION}",
        "written_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


# --- OpenStreetMap coverage ---------------------------------------------------


def overture_path(theme: str, type_: str) -> str:
    return OVERTURE.format(release=OSM_RELEASE, theme=theme, type=type_)


def read_osm_areas(iso2: str) -> list[dict]:
    """OpenStreetMap protected areas of 10 km2 or more whose inside point is in
    the country's land outline, from Overture. Only the shape and whether it
    carries a protection tag are kept."""
    import duckdb

    con = duckdb.connect()
    con.execute(
        "install spatial; load spatial; install httpfs; load httpfs; "
        "set s3_region='us-west-2'; set geometry_always_xy=true"
    )
    con.execute(
        f"""
        create temp table outline as
        select geometry, bbox
        from read_parquet('{overture_path("divisions", "division_area")}')
        where subtype = 'country' and class = 'land' and country = ?
        """,
        [iso2.upper()],
    )
    if con.execute("select count(*) from outline").fetchone()[0] == 0:
        raise SystemExit(f"Overture has no land outline for {iso2}")
    rows = con.execute(
        f"""
        select ST_AsWKB(area.geometry) as wkb,
          coalesce(map_contains(area.source_tags, 'protection_title')
            or map_contains(area.source_tags, 'protect_class'), false) as tagged
        from read_parquet('{overture_path("base", "land_use")}') as area, outline
        where area.bbox.xmin <= outline.bbox.xmax and area.bbox.xmax >= outline.bbox.xmin
          and area.bbox.ymin <= outline.bbox.ymax and area.bbox.ymax >= outline.bbox.ymin
          and (area.subtype = 'protected' or map_contains(area.source_tags, 'protect_class'))
          and ST_Area_Spheroid(area.geometry) / 1e6 >= ?
          and ST_Intersects(ST_PointOnSurface(area.geometry), outline.geometry)
        """,
        [OSM_MIN_KM2],
    ).fetchall()
    return [{"wkb": bytes(wkb), "tagged": bool(tagged)} for wkb, tagged in rows]


def coverage_totals(places: list[dict], osm: list[dict], share: float = OSM_COVERED_SHARE) -> dict:
    """Totals only. places: each with designation and shape. osm: each with shape
    and tagged. Shapes in EPSG:6933.

    A place is matched when one OpenStreetMap area and the place each hold at
    least `share` of the other, so a small area inside a large park is not
    matched by the park. An OpenStreetMap area that the places cover by less
    than `share` is ground no place has."""
    import shapely

    osm_shapes = [area["shape"] for area in osm]
    place_shapes = [place["shape"] for place in places]
    osm_tree = shapely.STRtree(osm_shapes) if osm_shapes else None
    place_tree = shapely.STRtree(place_shapes) if place_shapes else None

    def matched(shape) -> bool:
        if osm_tree is None or shape.is_empty or shape.area == 0:
            return False
        for index in osm_tree.query(shape):
            other = osm_shapes[index]
            if other.area == 0:
                continue
            inside = derive_recognises.shared_area(shape, other)
            if inside / shape.area >= share and inside / other.area >= share:
                return True
        return False

    def covered(shape, tree, shapes) -> bool:
        if tree is None or shape.is_empty or shape.area == 0:
            return False
        near = [shapes[i] for i in tree.query(shape)]
        if not near:
            return False
        inside = sum(derive_recognises.shared_area(shape, other) for other in near)
        # Overlapping neighbours can count the same ground twice: cap at the whole.
        return min(inside, shape.area) / shape.area >= share

    by_designation: dict[str, dict] = {}
    for place in places:
        entry = by_designation.setdefault(place["designation"] or "(none)", {"places": 0, "matched": 0})
        entry["places"] += 1
        entry["matched"] += matched(place["shape"])
    for entry in by_designation.values():
        entry["missed"] = entry["places"] - entry["matched"]
    only_osm = sum(not covered(area["shape"], place_tree, place_shapes) for area in osm)
    return {
        "places": len(places),
        "matched_by_osm": sum(entry["matched"] for entry in by_designation.values()),
        "by_designation": dict(sorted(by_designation.items(), key=lambda item: -item[1]["places"])),
        "osm_areas": len(osm),
        "osm_areas_no_place_covers": only_osm,
        "osm_areas_with_protection_tag": sum(area["tagged"] for area in osm),
        "match_share": share,
    }


def osm_coverage(iso3: str, iso2: str) -> dict:
    iso3 = iso3.upper()
    work = work_dir()
    conn = import_wdpa.open_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(PLACES, {"iso3": [iso3], "ids": []})
            places = [dict(row) for row in cur.fetchall()]
        conn.commit()
    finally:
        conn.close()
    project = projector()
    for place in places:
        place["shape"] = equal_area_shape(place.pop("wkb"), project)
    osm = read_osm_areas(iso2)
    for area in osm:
        area["shape"] = equal_area_shape(area.pop("wkb"), project)
    totals = coverage_totals(places, osm)
    totals.update({
        "iso3": iso3,
        "source": f"OpenStreetMap through Overture {OSM_RELEASE}, base/land_use",
        "written_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    })
    (work / f"osm_coverage_{iso3.lower()}.json").write_text(json.dumps(totals, indent=2) + "\n")
    print(json.dumps(totals, indent=2), flush=True)
    return totals


def main() -> None:
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "report":
        report(args[1])
    elif len(args) == 3 and args[0] == "osm-coverage":
        osm_coverage(args[1], args[2])
    else:
        raise SystemExit("usage: find_stale_records.py report ISO3 | osm-coverage ISO3 ISO2")


if __name__ == "__main__":
    main()
