#!/usr/bin/env python3
"""Clean a contributed boundary file and match it to places (Central African Units task 01).

  clean SET FILE
        Read-only. SET is nordubangi or chinko. Reads FILE (GeoJSON or KML),
        keeps the units the parcel names, repairs each shape, and cleans the set
        as one coverage in an equal-area projection: snap and fill gaps narrower
        than GAP_M, and give each overlap to the neighbour with the longest
        shared border. Left-out polygons (farm and transhumance zones) hold their
        space while the coverage is cleaned, then are dropped. Writes, under
        CONTRIBUTED_WORK_DIR:
          cleaned/<set>.geojson   the cleaned units, WGS84
          changes/<set>.geojson   the pieces each unit gained or lost
          match/<set>.json        each unit's decision, name and designation
          report/<set>.tsv        area before and after, widest edge move, flags
        and prints the set's total change and every flagged unit.

Nothing is written to a database. Task 02 loads the confirmed match file from
supabase/contributed/<set>.json with the cleaned shapes from the work directory.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

import shapely
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Polygon, mapping, shape

GAP_M = 500.0  # The user's threshold: gaps between neighbours narrower than this are closed.
SNAP_M = -1.0  # GEOS's minimal snapping. 250 m collapsed narrow units (the Mbomou river DFC); open gaps are closed by close_open_gaps.
PART_M2 = 10_000.0  # 0.01 km², the boundary QC small-part threshold.
HOLE_M2 = 1_000.0  # 0.001 km², the boundary QC small-hole threshold.
FLAG_CHANGE = 0.01  # Show the user a unit whose area changes more than 1% ...
FLAG_SHIFT_M = 500.0  # ... or whose edge moves more than 500 m.
CORRIDOR_ALONG_M = 1000.0  # ... or whose filled gaps hold more than 1 km of livestock corridor.
DETAIL_RATIO = 1.5  # Where two edges disagree, one drawn this much more densely stays, and the other gives way,
DETAIL_MORE = 2.0  # ... if it also has at least this many more vertices per km. Two coarse edges (0.2 and 0.3) tie.

# Chinko KML folders, by the prefix of the innermost folder that names a kind.
# Kept kinds become units; left-out polygon kinds hold their space while cleaning.
CHINKO_KINDS = [
    ("PPP-WCS_ZTB", "ZTB"),
    ("ZTB", "ZTB"),
    ("Couloir-pour-le-bétail", "corridor"),
    ("Zone-agricole", "farm"),
    ("PN_", "PN"),
    ("RF_", "RF"),
    ("SDC_", "SDC"),
    ("ZCV", "ZCV"),
    ("DFC", "DFC"),
]
KEPT = {"PN", "RF", "SDC", "ZCV", "DFC", "NU-PN", "NU-RF", "NU-DC"}
SPACE_HOLDERS = {"ZTB", "farm"}

# kind: (designation, French designation, IUCN category). The user chose English
# in `designation`, as WDPCA stores it, with the French kept beside it.
DESIGNATIONS = {
    "PN": ("National Park", "Parc national", "II"),
    "RF": ("Faunal Reserve", "Réserve de faune", "IV"),
    "SDC": ("Hunting Sector", "Secteur de chasse", "VI"),
    "ZCV": ("Community Hunting Zone", "Zone cynégétique villageoise", "VI"),
    "DFC": ("Community Wildlife Area", "Domaine faunique communautaire", "VI"),
    "NU-PN": ("National Park", "Parc national", "II"),
    "NU-RF": ("Faunal Reserve", "Réserve de faune", "IV"),
    "NU-DC": ("Hunting Domain", "Domaine de chasse", "VI"),
}
NORDUBANGI_TYPES = {"Parc National": "NU-PN", "Réserve de Faune": "NU-RF", "Domaine de Chasse": "NU-DC"}

# Source names of units that are the same unit as a hosted place (parcel, 23 December 2026).
# None as the name keeps the place's own name.
CHINKO_MATCHES = {
    "Parc-National-Chinko": ("45905169-301a-4373-82ef-cd476ef5f6dc", None),
    "Parc-National-Yata-Ngaya": ("51f2dd8d-cb53-4d07-ab7f-cf205ca9054d", None),
    "Parc-National-Zemongo": ("25c06e1a-942e-4ce1-8927-4016ff7716a3", None),
    "PPP-WCS_Parc-National-Bamingui-Bangoran-Awakaba": (
        "8b888cd4-6fb4-46f2-ba32-9c72d4b0957e", "Bamingui-Bangoran-Awakaba"),
    "PPP-WCS_Réserve-de-Faune-de-Ouandja-Vakaga": ("fe845292-82f4-45f7-a3ae-d5e9c0bad36d", None),
    "PPP-WCS_Réserve-de-Faune-de-L'Aouk-Aoukale": ("2ca2603c-9006-4adb-9325-5910082591ee", None),
}
RECOGNISED_BY = {"PPP-WCS_Parc-National-Manovo-Gounda": "86162abc-e54f-4049-9ba2-9434aa050062"}
# Hosted places replaced by units of a set: (place id, name, source names of the units).
REPLACED = {
    "nordubangi": [("da1d4f4e-a25e-407e-8a6f-be22db0dcd75", "Abumonbazi", None)],
    "chinko": [
        ("767ef008-da40-4ad6-acf2-ff5a8da420ef", "Andre Felix", ["Parc-National-Yata-Ngaya"]),
        ("dc090eed-841b-4ee9-9923-ad5277ba0c09", "Avakaba Presidential Park",
         ["PPP-WCS_Parc-National-Bamingui-Bangoran-Awakaba"]),
    ],
}
# Pieces of a source name that describe the unit rather than name it.
DESCRIPTIVE = re.compile(
    r"^(PPP-WCS|Chasse-au-trophée(-\d+)?|pêche-communautaire|Zone-de-Conservation-et-Tourisme|"
    r"Secteur-fermé-.*|Parc-National|Réserve-de-Faune(-de)?)$",
    re.IGNORECASE,
)
AREA_PIECE = re.compile(r"^[\d',.]+(ha|km²)$")
CODED = re.compile(r"^(SDC|ZCV|DFC)((?:-\d+)*)(?:-(.*))?$")
SPELLING = {"Lkame": "Likame"}  # The Nord-Ubangi reserve and hunting domain misspell the block.


def work_dir() -> Path:
    path = Path(os.environ.get("CONTRIBUTED_WORK_DIR") or Path(tempfile.gettempdir()) / "contributed-work")
    path.mkdir(parents=True, exist_ok=True)
    return path


# --- reading ---------------------------------------------------------------


def _kml_rings(polygon, ns: str) -> Polygon | None:
    def ring(el):
        text = el.find(f"{ns}LinearRing/{ns}coordinates")
        if text is None or not (text.text or "").strip():
            return None
        return [tuple(float(v) for v in point.split(",")[:2]) for point in text.text.split()]

    outer_el = polygon.find(f"{ns}outerBoundaryIs")
    outer = ring(outer_el) if outer_el is not None else None
    if not outer or len(outer) < 4:
        return None
    inners = [r for r in (ring(el) for el in polygon.findall(f"{ns}innerBoundaryIs")) if r and len(r) >= 4]
    return Polygon(outer, inners)


def kml_geometry(placemark, ns: str):
    polygons = [p for p in (_kml_rings(el, ns) for el in placemark.iter(f"{ns}Polygon")) if p is not None]
    if polygons:
        return MultiPolygon(polygons) if len(polygons) > 1 else polygons[0]
    lines = [el for el in placemark.iter(f"{ns}LineString")]
    if lines:
        coords = [
            [tuple(float(v) for v in point.split(",")[:2]) for point in el.find(f"{ns}coordinates").text.split()]
            for el in lines
        ]
        return shapely.multilinestrings(coords) if len(coords) > 1 else shapely.linestrings(coords[0])
    return None


def chinko_kind(folders: list[str]) -> str | None:
    for folder in reversed(folders):
        for prefix, kind in CHINKO_KINDS:
            if folder.startswith(prefix):
                return kind
    return None


def read_kml(path: Path) -> list[dict]:
    root = ET.parse(path).getroot()
    ns = root.tag.split("}")[0] + "}" if root.tag.startswith("{") else ""
    features: list[dict] = []
    folder_index = 0

    def walk(element, folders: list[str]):
        nonlocal folder_index
        for child in element:
            tag = child.tag.replace(ns, "")
            if tag not in ("Document", "Folder"):
                continue
            name_el = child.find(f"{ns}name")
            here = folders + [(name_el.text or "").strip() if name_el is not None else ""]
            index = folder_index
            folder_index += 1
            for p_index, placemark in enumerate(child.findall(f"{ns}Placemark")):
                name = (placemark.findtext(f"{ns}name") or "").strip()
                features.append({
                    "record_id": f"{path.name}#{index}.{p_index}",
                    "folder": here[-1],
                    "kind": chinko_kind(here),
                    "source_name": name,
                    "description": (placemark.findtext(f"{ns}description") or "").strip(),
                    "geometry": kml_geometry(placemark, ns),
                })
            walk(child, here)

    walk(root, [])
    return features


def read_geojson(path: Path) -> list[dict]:
    data = json.loads(path.read_text(encoding="utf-8"))
    features = []
    for index, feature in enumerate(data["features"]):
        props = feature.get("properties") or {}
        geom = shapely.force_2d(shape(feature["geometry"]))
        features.append({
            "record_id": f"{path.name}#{index}",
            "folder": None,
            "kind": NORDUBANGI_TYPES.get(props.get("Type")),
            "source_name": (props.get("Short Name") or props.get("Name") or "").split("\n")[0].strip(),
            "description": props.get("Name") or "",
            "reported_km2": props.get("Area Reported"),
            "geometry": geom,
        })
    return features


def read(path: Path) -> list[dict]:
    return read_kml(path) if path.suffix.lower() == ".kml" else read_geojson(path)


# --- names -----------------------------------------------------------------


def area_piece_km2(source_name: str) -> float | None:
    for piece in source_name.split("_"):
        match = re.match(r"^([\d',.]+)(ha|km²)$", piece)
        if match:
            value = float(match.group(1).replace("'", "").replace(",", ""))
            return value / 100 if match.group(2) == "ha" else value
    return None


def proposed_name(source_name: str, kind: str) -> str:
    """A plain name: no kind prefix, area or descriptive piece; the code number in brackets."""
    if kind.startswith("NU-"):
        name = re.sub(r"^(Parc National|Réserve de Faune|Domaine de Chasse)\s+", "", source_name)
        for wrong, right in SPELLING.items():
            name = name.replace(wrong, right)
        return re.sub(r"\s+[\d']+km2$", "", name).strip()
    pieces = [p for p in source_name.split("_") if p and not AREA_PIECE.match(p)]
    code = None
    words: list[str] = []
    for piece in pieces:
        coded = CODED.match(piece)
        if coded and code is None:
            numbers = coded.group(2).strip("-")
            code = f"{coded.group(1)} {numbers}" if numbers else None
            if coded.group(3):
                words.append(coded.group(3))
            continue
        piece = re.sub(r"^(Chasse-au-trophée-\d+-|Parc-National-|Réserve-de-Faune-de-|Réserve-de-Faune-)", "", piece)
        if piece and not DESCRIPTIVE.match(piece):
            words.append(piece)
    name = " – ".join(words)
    if kind == "RF" and name.startswith("L'"):
        name = name[2:]
    return f"{name} ({code})" if code else name


def unique_names(rows: list[dict]) -> None:
    """Two units of one designation with one name keep their area."""
    seen = Counter((r["name"], r["designation"]) for r in rows)
    for row in rows:
        if seen[(row["name"], row["designation"])] > 1:
            km2 = round(row["source_km2"])
            row["name"] = (row["name"][:-1] + f", {km2} km²)") if row["name"].endswith(")") else (
                f"{row['name']} ({km2} km²)")


# --- geometry --------------------------------------------------------------


def projector(geoms):
    west, south, east, north = shapely.total_bounds(geoms)
    lat0, lon0 = (south + north) / 2, (west + east) / 2
    crs = f"+proj=laea +lat_0={lat0:.4f} +lon_0={lon0:.4f} +datum=WGS84 +units=m +no_defs"
    forward = Transformer.from_crs("EPSG:4326", crs, always_xy=True)
    back = Transformer.from_crs(crs, "EPSG:4326", always_xy=True)

    def to_m(g):
        return shapely.transform(g, lambda xy: _apply(forward, xy))

    def to_deg(g):
        return shapely.transform(g, lambda xy: _apply(back, xy))

    return to_m, to_deg


def _apply(transformer, xy):
    import numpy as np

    x, y = transformer.transform(xy[:, 0], xy[:, 1])
    return np.column_stack([x, y])


def polygonal(geom):
    """The polygons of a result, as one Polygon or MultiPolygon."""
    parts = polygons_of(geom)
    return parts[0] if len(parts) == 1 else MultiPolygon(parts)


def output(geom):
    """WGS84 at 7 decimals (about 1 cm), repaired only if the rounding broke it."""
    import numpy as np

    rounded = shapely.transform(geom, lambda xy: np.round(xy, 7))
    return rounded if rounded.is_valid else shapely.make_valid(rounded, method="structure")


def polygons_of(geom) -> list[Polygon]:
    if geom is None or geom.is_empty:
        return []
    if isinstance(geom, Polygon):
        return [geom]
    if isinstance(geom, MultiPolygon):
        return list(geom.geoms)
    if hasattr(geom, "geoms"):
        return [p for g in geom.geoms for p in polygons_of(g)]
    return []


def repair(geom) -> tuple[MultiPolygon | Polygon, int, int]:
    """Valid polygons, without parts under PART_M2 or holes under HOLE_M2 (projected metres)."""
    fixed = geom if geom.is_valid else shapely.make_valid(geom, method="structure", keep_collapsed=False)
    parts, dropped_parts, dropped_holes = [], 0, 0
    for poly in polygons_of(fixed):
        if poly.area < PART_M2:
            dropped_parts += 1
            continue
        holes = [h for h in poly.interiors if Polygon(h).area >= HOLE_M2]
        dropped_holes += len(poly.interiors) - len(holes)
        parts.append(Polygon(poly.exterior, holes))
    if not parts:
        raise ValueError("nothing left after repair")
    result = parts[0] if len(parts) == 1 else MultiPolygon(parts)
    return result, dropped_parts, dropped_holes


def widest(pieces) -> float:
    """How far an edge moved: the widest piece gained or lost, as the diameter of its largest
    inscribed circle. A filled sliver counts its width, not its length."""
    best = 0.0
    for piece in pieces:
        for poly in polygons_of(piece):
            if poly.area >= 1.0:
                best = max(best, 2 * shapely.maximum_inscribed_circle(poly, 1.0).length)
    return best


def facing_detail(geoms: list, reach_m: float = GAP_M):
    """How carefully each unit's edge is drawn where it faces each neighbour: vertices per km of
    a's boundary within reach_m of b, for every pair of units within reach_m. Scored once per
    pair, so a long border costs one cut, not one per piece."""
    reach = [shapely.buffer(g, reach_m) for g in geoms]
    tree = shapely.STRtree(geoms)
    scores: dict[tuple[int, int], float] = {}
    for a, g in enumerate(geoms):
        for b in (int(j) for j in tree.query(reach[a], predicate="intersects")):
            if b == a:
                continue
            line = shapely.intersection(g.boundary, reach[b])
            km = line.length / 1000
            scores[(a, b)] = len(shapely.get_coordinates(line)) / km if km > 0.01 else 0.0
    return scores


def coarser_of(scores: dict, a: int, b: int) -> int | None:
    """The unit whose edge gives way between a and b, or None when neither is drawn clearly more
    densely than the other (DETAIL_RATIO times, and DETAIL_MORE vertices per km more)."""
    sa, sb = scores.get((a, b), 0.0), scores.get((b, a), 0.0)
    if min(sa, sb) == 0 or abs(sa - sb) < DETAIL_MORE:
        return None
    if sa >= DETAIL_RATIO * sb:
        return b
    if sb >= DETAIL_RATIO * sa:
        return a
    return None


def keep_detailed_edges(geoms: list, gap_m: float = GAP_M) -> list:
    """Where neighbours disagree and one edge is drawn clearly more carefully (a river traced
    vertex by vertex against a few straight lines), the border follows the careful edge. An
    overlap goes to the careful unit; a gap goes to the coarse unit. Pieces between edges of
    like detail are left to the longest-border rule."""
    scores = facing_detail(geoms, gap_m)
    clear = [(a, b) for a, b in {tuple(sorted(pair)) for pair in scores} if coarser_of(scores, a, b) is not None]
    if not clear:
        return list(geoms)
    out = list(geoms)
    for a, b in clear:
        loser = coarser_of(scores, a, b)
        if not out[a].intersects(out[b]):
            continue
        overlap = polygonal(shapely.intersection(out[a], out[b]))
        if overlap.area >= 1.0:
            out[loser] = polygonal(shapely.difference(out[loser], overlap))
    taken: dict[int, list] = {}
    where = shapely.union_all([shapely.intersection(shapely.buffer(geoms[a], gap_m), shapely.buffer(geoms[b], gap_m))
                               for a, b in clear])
    for piece, touching, borders in gap_pieces(out, gap_m, where):
        a, b = sorted(touching, key=lambda i: borders[i], reverse=True)[:2]
        loser = coarser_of(scores, a, b)
        if loser is not None:
            taken.setdefault(loser, []).append(piece)
    for i, pieces in taken.items():
        out[i] = polygonal(shapely.union_all([out[i], *pieces]))
    return out


def gap_pieces(geoms: list, gap_m: float, where=None):
    """The gaps narrower than gap_m that lie between two or more units, also where the gap opens
    to the outside, which coverage_clean leaves. A morphological closing of the union finds them;
    a piece that touches only one unit is a notch in its own edge and is skipped. Yields each piece,
    the units it touches, and their border lengths along it; with where, only the pieces in it."""
    union = shapely.union_all(geoms)
    closed = shapely.buffer(shapely.buffer(union, gap_m / 2, join_style="mitre", mitre_limit=10.0),
                            -gap_m / 2, join_style="mitre", mitre_limit=10.0)
    pieces = [p for p in polygons_of(shapely.difference(closed, union)) if p.area >= 1.0]
    if where is not None:
        shapely.prepare(where)
        pieces = [p for p in pieces if where.intersects(p)]
    tree = shapely.STRtree(geoms)
    rims: dict[int, object] = {}  # each unit's edge widened by 1 m, built once

    def rim(i: int):
        if i not in rims:
            rims[i] = shapely.buffer(geoms[i].boundary, 1.0)
            shapely.prepare(rims[i])
        return rims[i]

    for piece in pieces:
        edge = piece.boundary
        near = [int(i) for i in tree.query(piece, predicate="dwithin", distance=1.0)]
        borders = {i: shapely.intersection(edge, rim(i)).length for i in near}
        touching = [i for i, length in borders.items() if length > 1.0]
        if len(touching) >= 2:
            yield piece, touching, borders


def close_open_gaps(geoms: list, gap_m: float = GAP_M) -> list:
    """Fill the gaps between neighbours (gap_pieces); each goes to the neighbour with the longest
    border along it."""
    out = list(geoms)
    for piece, touching, borders in list(gap_pieces(out, gap_m)):
        winner = max(touching, key=lambda i: borders[i])
        out[winner] = polygonal(shapely.union(out[winner], piece))
    return out


def clean_coverage(geoms: list, gap_m: float = GAP_M, snap_m: float = SNAP_M) -> list:
    """Borders first follow the more carefully drawn edge (keep_detailed_edges). Then overlaps go
    to the neighbour with the longest border, enclosed gaps under gap_m are filled, edges snapped
    within snap_m; then the open gaps between neighbours closed, and the coverage made exact again."""
    first = shapely.coverage_clean(keep_detailed_edges(geoms, gap_m), gap_width=gap_m, snapping_distance=snap_m,
                                   merge_strategy="longest_border")
    closed = close_open_gaps(list(first), gap_m)
    final = shapely.coverage_clean(closed, gap_width=gap_m, snapping_distance=-1,
                                   merge_strategy="longest_border")
    return [shapely.make_valid(g) if not g.is_valid else g for g in final]


# --- the set ---------------------------------------------------------------


def decision_for(set_name: str, feature: dict) -> dict:
    designation, designation_fr, iucn = DESIGNATIONS[feature["kind"]]
    name = proposed_name(feature["source_name"], feature["kind"])
    row = {
        "record_id": feature["record_id"],
        "source_name": feature["source_name"],
        "decision": "new_place",
        "place_id": None,
        "name": name,
        "designation": designation,
        "designation_fr": designation_fr,
        "iucn_category": iucn,
        "iso3": ["COD"] if set_name == "nordubangi" else ["CAF"],
        "legal_status": None,
        "status_year": None,
    }
    if set_name == "nordubangi":
        if feature["kind"] == "NU-PN":
            row["legal_status"], row["status_year"] = "Proposed", None
        else:
            row["legal_status"], row["status_year"] = "Designated", 2008
        return row
    base = re.sub(r"_[\d',.]+(ha|km²)$", "", feature["source_name"])
    if base in CHINKO_MATCHES:
        place_id, keep_name = CHINKO_MATCHES[base]
        row.update(decision="new_boundary", place_id=place_id, name=keep_name, legal_status=None,
                   status_year=None, note="keeps the place's WDPCA legal status and year")
        return row
    if base in RECOGNISED_BY:
        row.update(legal_status="Designated", status_year=None, recognised_by=RECOGNISED_BY[base])
        return row
    row["legal_status"], row["status_year"] = "Proposed", 2026
    return row


def run_clean(set_name: str, path: Path, work: Path) -> dict:
    features = [f for f in read(path) if f["geometry"] is not None]
    kept = [f for f in features if f["kind"] in KEPT]
    holders = [f for f in features if f["kind"] in SPACE_HOLDERS]
    corridors = [f for f in features if f["kind"] == "corridor"]
    unknown = [f["source_name"] for f in features if f["kind"] is None]
    if unknown:
        raise SystemExit(f"features of no known kind: {unknown[:5]}")
    to_m, to_deg = projector([f["geometry"] for f in kept])

    before, after_repair, dropped = [], [], []
    for f in kept + holders:
        g = to_m(f["geometry"])
        before.append(g)
        fixed, parts, holes = repair(g)
        after_repair.append(fixed)
        dropped.append((parts, holes, not g.is_valid))
    # A left-out zone only reserves gap space: it never takes land from a unit.
    units_union = shapely.union_all(after_repair[: len(kept)])
    for j in range(len(kept), len(after_repair)):
        after_repair[j] = polygonal(shapely.difference(after_repair[j], units_union))
    after_repair = [g for i, g in enumerate(after_repair) if i < len(kept) or not g.is_empty]
    cleaned = clean_coverage(after_repair)
    units = cleaned[: len(kept)]
    corridor_m = shapely.union_all([to_m(f["geometry"]) for f in corridors]) if corridors else None

    report, changes, cleaned_features, rows = [], [], [], []
    for i, f in enumerate(kept):
        b, a = before[i], units[i]
        b_valid = b if b.is_valid else shapely.make_valid(b, method="structure")
        b_area, a_area = b_valid.area / 1e6, a.area / 1e6
        change = (a_area - b_area) / b_area
        gained = shapely.difference(a, b_valid)
        lost = shapely.difference(b_valid, a)
        shift = widest([gained, lost])
        flags = []
        if abs(change) > FLAG_CHANGE:
            flags.append(f"area {change:+.1%}")
        if shift > FLAG_SHIFT_M:
            flags.append(f"shift {shift:.0f} m")
        along = shapely.intersection(gained, corridor_m).length if corridor_m is not None else 0.0
        if along > CORRIDOR_ALONG_M:
            flags.append(f"{along / 1000:.1f} km of livestock corridor inside a filled gap")
        parts, holes, was_invalid = dropped[i]
        report.append({
            "record_id": f["record_id"], "source_name": f["source_name"],
            "km2_before": round(b_area, 3), "km2_after": round(a_area, 3), "change_pct": round(change * 100, 3),
            "shift_m": round(shift, 1), "was_invalid": was_invalid, "parts_dropped": parts,
            "holes_dropped": holes, "flags": "; ".join(flags),
        })
        for piece, kind in ((gained, "gained"), (lost, "lost")):
            for poly in polygons_of(piece):
                if poly.area >= 1.0:
                    changes.append({"type": "Feature", "properties": {
                        "record_id": f["record_id"], "change": kind, "m2": round(poly.area)},
                        "geometry": mapping(output(to_deg(poly)))})
        row = decision_for(set_name, f)
        row["source_km2"] = round(b_area, 3)
        row["km2"] = round(a_area, 3)
        row["shift_m"] = round(shift, 1)
        rows.append(row)
        cleaned_features.append({"type": "Feature", "properties": {
            "record_id": f["record_id"], "source_name": f["source_name"]},
            "geometry": mapping(output(to_deg(a)))})

    unique_names([r for r in rows if r["decision"] == "new_place"])
    by_source = {re.sub(r"_[\d',.]+(ha|km²)$", "", r["source_name"]): r["record_id"] for r in rows}
    replaced = []
    for place_id, name, sources in REPLACED.get(set_name, []):
        units_of = [r["record_id"] for r in rows] if sources is None else [by_source[s] for s in sources]
        replaced.append({"decision": "replaced", "place_id": place_id, "name": name, "replaced_by": units_of})

    checks = {
        "units": len(kept),
        "space_holders": len(holders),
        "corridors": len(corridors),
        "all_valid": all(g.is_valid for g in units),
        "no_overlaps": bool(shapely.coverage_is_valid(cleaned)),
        "near_miss_km": round(sum(e.length for e in shapely.coverage_invalid_edges(cleaned, gap_width=GAP_M)
                                  if e is not None and not e.is_empty) / 1000, 1),
        "km2_before": round(sum(r["km2_before"] for r in report), 1),
        "km2_after": round(sum(r["km2_after"] for r in report), 1),
    }
    checks["change_pct"] = round((checks["km2_after"] - checks["km2_before"]) / checks["km2_before"] * 100, 3)
    write_outputs(set_name, work, cleaned_features, changes, rows + replaced, report, checks)
    return {"checks": checks, "flagged": [r for r in report if r["flags"]]}


def write_outputs(set_name, work, cleaned, changes, match, report, checks) -> None:
    for folder in ("cleaned", "changes", "match", "report"):
        (work / folder).mkdir(parents=True, exist_ok=True)
    fc = lambda features: {"type": "FeatureCollection", "features": features}  # noqa: E731
    (work / "cleaned" / f"{set_name}.geojson").write_text(json.dumps(fc(cleaned), ensure_ascii=False))
    (work / "changes" / f"{set_name}.geojson").write_text(json.dumps(fc(changes), ensure_ascii=False))
    (work / "match" / f"{set_name}.json").write_text(
        json.dumps({"set": set_name, "checks": checks, "units": match}, ensure_ascii=False, indent=2) + "\n")
    with (work / "report" / f"{set_name}.tsv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(report[0]), delimiter="\t")
        writer.writeheader()
        writer.writerows(report)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    clean_args = commands.add_parser("clean")
    clean_args.add_argument("set", choices=["nordubangi", "chinko"])
    clean_args.add_argument("file", type=Path)
    args = parser.parse_args()
    work = work_dir()
    result = run_clean(args.set, args.file, work)
    print(json.dumps(result["checks"], indent=2))
    for row in result["flagged"]:
        print(f"FLAG {row['record_id']}  {row['source_name'][:60]}  {row['flags']}")
    print(f"outputs under {work}")


if __name__ == "__main__":
    main()
