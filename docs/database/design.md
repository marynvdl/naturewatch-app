# Database design

The target design of the Sooty Earth database in Supabase (PostgreSQL with PostGIS). It came out of the [Database Honing](../archive/parcels/database-honing.md) parcel. Why each choice was made is in [decisions.md](decisions.md).

**Status: proposed, partly in place.** When a stage lands, its section is marked *in place*. The working schema until then is described in [docs/blueprint.md](../blueprint.md) and [supabase/README.md](../../supabase/README.md).

## 1. What owns what

| System | Owns |
| --- | --- |
| **Database** | Places, boundaries and their versions, quality findings, Stats eligibility, relationships, publication state, application-facing Stats, sources and licences, images and their review, users and roles |
| **Cookbook** (analysis repo) | How a layer is made: seed and sprout paths, class values, resampling, tile settings |
| **STAC catalogue** | The inventory of raster assets beside each sprout |
| **Data Store, Tiles Store** | The raster and tile files |
| **PMTiles** | A display copy of boundaries. Never the source of truth. Every feature carries `places.id`. |

The database keeps only what it needs to point at a layer: the sprout id, which is also the recipe id and the STAC collection id, plus a title, a period, and a source. It does not copy recipes or STAC items.

## 2. Conceptual model

A **Place** is something on Earth with a name: a country, a national park, a World Heritage Site, an ecoregion, an old-growth forest. It has a stable id that never changes.

A Place has a **type**. Each type belongs to a **category**. Some categories add their own **details**, for example a conservation area's IUCN category.

A Place has one or more **boundaries**. Each boundary is a version with its own source. One boundary at most is current. Old boundaries are kept.

Each boundary has **quality checks**. A boundary can be visible and approved and still be kept out of Stats.

A Place can have **relationships** with other Places: a park is located in a country, a World Heritage Site recognises a park.

A **Stat** is a number calculated for one boundary version, from one sprout, with one method, for one period, in one run.

A **source** says where something came from: a dataset and its release, a paper, a platform such as Wikimedia Commons, or a contributor. Each record that needs provenance points at its source.

An **image** can be linked to many Places. Each link is reviewed on its own.

A **profile** is a signed-in person. Supabase Auth handles sign-in. A **role** says what a person may do.

## 3. Status fields

Different questions get different fields. No single `status` mixes them.

| Question | Field | On |
| --- | --- | --- |
| Can users see it? | `publication_status`: `draft`, `published`, `withdrawn`, `merged` | Place |
| Is this boundary accepted as true? | `review_status`: `proposed`, `approved`, `rejected`, `withdrawn` | Boundary |
| Which boundary is in use? | `is_current` | Boundary |
| Is the shape trustworthy? | `qc_status`: `unchecked`, `passed`, `flagged`, `accepted`, `rejected` | Boundary |
| May Stats use it? | `stats_eligibility`: `pending`, `eligible`, `excluded` | Boundary |
| Is this correction accepted? | `review_status`: `submitted`, `approved`, `rejected` | Layer correction |
| Does it need attention? | A row in `place_attention`, set by an admin with a reason they write. Derived findings, such as boundary checks, come with Shaping Boundaries. | Place |

An example: a Canadian protected area with over a hundred small parts is `published`. Its boundary is `approved` and current, `flagged` by the `small_components` check, and `pending` for Stats until an editor decides.

## 4. Tables

Types: `uuid`, `text`, `timestamptz`, `date`, `double precision`, `integer`, `boolean`, `jsonb`, `geometry(MultiPolygon, 4326)`. Every table has `created_at timestamptz not null default now()`. Tables whose rows change also have `updated_at`, set by the shared trigger `set_updated_at()`.

### 4.1 Places

*In place* for `place_categories`, `place_types`, `places.place_type_id`, `publication_status`, `merged_into_place_id`, `place_source_ids`, and `conservation_area_details` since task 04 (`20261112100000_types_and_details.sql`). Since task 09 (`20261120100000_recognitions.sql`, `20261120110000_recognition_places.sql`) the category `recognition` and its six types, `world_heritage_site`, `ramsar_site`, `biosphere_reserve`, `natura_2000_site`, `emerald_site`, and `other_recognition`, and `recognition_details` are *in place*. Since Ecoregions task 01 (`20261127100000_ecoregions.sql`) the category `ecology`, its type `ecoregion`, and `ecoregion_details` are *in place*. `supabase/import_ecoregions.py` loads the 846 terrestrial ecoregions of RESOLVE Ecoregions 2017 as published places, each with a version 1 boundary and a confirmed `eco_id` source id. Since Ecoregions task 06 (`20261129100000_wikidata_source.sql`) the source `wikidata` is *in place*, and an ecoregion matched to its Wikidata item has a confirmed `wikidata_item` source id, such as `Q131377`, written by `supabase/match_ecoregion_wikidata.py` (supabase/README.md). Rock and Ice is not imported. Which WDPCA designations are recognitions is record 21. `recognition_type_for_designation()` is the only place that list is written, and `move_recognition_places()` moved those places out of the conservation areas, keeping their ids, boundaries, source ids, and stats. `places.submitted_by` comes with contributors, deferred in [Molding Places](../archive/parcels/molding-places.md). `place_source_ids.matched_by` comes with `confirm_source_match` in [Shaping Boundaries](../archive/parcels/shaping-boundaries.md). `old_growth_details` comes with its records. `designation_type` is set from WDPCA `DESIG_TYPE`, and `recognition_details.criteria` from `INT_CRIT`, by `import_wdpa.py attributes` (task 09). The WDPCA fields not yet imported (`protection_kind`, `legal_status`, `status_year`, `governance_type`, `source_attributes`) stay null until the next import. A conservation area place is one WDPCA parcel (record 20). Task 05 merged the parcels of each multi-parcel site, and task 05a undid it (`unmerge_wdpa_site_parcels()`). A `proposed` `wdpa_site_id` row marks a site whose parcels a person has not yet decided to merge or keep apart. Since task 06 (`20261117100000_merge_wdpa_site.sql`) a person decides with `keep_wdpa_site_apart(site_id)` or `merge_wdpa_site(site_id, name)`. Both confirm the site row. On a site with several published places, a confirmed `wdpa_site_id` means a person kept them apart. `merge_wdpa_site` keeps the place holding the site row, gives it the union of the parcels as its next boundary version, and sets the others to `merged`. `place_merged_into(id)` returns the published place a merged place went to, so its old address still opens. The 74 sites were decided on 11 November 2026 (`20261117110000_wdpa_site_decisions.sql`). There is no unmerge function yet. Each merged parcel's superseded boundary keeps its SITE_PID. The importer's reconciliation report (record 4) is *in place* since task 05b (`supabase/import_wdpa.py reconcile`). The importer writes only when every record is `unchanged` or `reshaped`. Its writes for the other classes come with the first release or review that needs them.

**`place_categories`** — lookup.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | `administration`, `conservation_area`, `old_growth`, `ecology`, `recognition` |
| `title` | text | |

**`place_types`** — lookup. A new type is one row.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | e.g. `earth`, `continent`, `country`, `conservation_area`, `old_growth`, `ecoregion`, `world_heritage_site`, `ramsar_site` |
| `place_category_id` | text FK → `place_categories` | `on update cascade` |
| `details_kind` | text, null | Which details table applies: `conservation_area`, `recognition`, `ecoregion`, `old_growth`, or null |
| `title` | text | |

**`places`** — the existing table, with its ids kept.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | Unchanged. PMTiles features carry it. |
| `name` | text | |
| `place_type_id` | text FK → `place_types` | `on update cascade` |
| `publication_status` | text | CHECK in `draft`, `published`, `withdrawn`, `merged` |
| `merged_into_place_id` | uuid FK → `places`, null | CHECK: set only when `merged`, and not equal to `id` |
| `withdrawal_reason` | text, null | Free text, at most 80 characters. Set only while `withdrawn`. |
| `withdrawal_note`, `withdrawn_by`, `withdrawn_at` | | Note at most 500 characters. `withdrawn_by` → `profiles` `on delete set null`. |
| `area_role` | text, null | `management_unit` or `additional_designation` on a conservation area, null on every other type ([record 25](decisions.md#25-management-units-and-additional-designations)) |
| `submitted_by` | uuid FK → `profiles`, null | For contributor suggestions |

`area_role` is *in place* since Management Units task 01 (`20261218100000_area_roles.sql`). A trigger gives a conservation area `management_unit` when it is added or becomes one. `set_area_role(place_id, role)` changes it, and `additional_designation` needs a confirmed `overlaps` link to a published management unit, which `has_management_unit()` reads. Triggers on `places` and `place_relationships` refuse a change that leaves a published additional designation without one. `additional_designation_ids()` returns the published ones to anyone, for the map.

Indexes: `(place_type_id, publication_status)`. `pg_trgm` on `name` only when search is measured slow.

**`place_source_ids`** — a Place's ids in other datasets. It keeps identity stable across releases.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `place_id` | uuid FK → `places` | |
| `source_id` | text FK → `sources` | The dataset, not the release |
| `id_kind` | text | e.g. `wdpa_site_pid` (the place), `wdpa_site_id` (its site) |
| `source_record_id` | text | |
| `match_status` | text | CHECK in `confirmed`, `proposed`, `retired` |
| `first_seen_release_id`, `last_seen_release_id` | uuid FK → `source_releases` | |
| `matched_by` | uuid FK → `profiles`, null | Null when the importer matched it |

Unique: `(source_id, id_kind, source_record_id) where match_status = 'confirmed'`. Index: `(place_id)`.

**`conservation_area_details`** — one row per conservation area.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id` | uuid PK, FK → `places` | |
| `protection_kind` | text | CHECK in `protected_area`, `oecm`. From WDPCA `PA_DEF`. |
| `designation` | text | WDPCA `DESIG_ENG` |
| `designation_type` | text | CHECK in `national`, `regional`, `international`, `not_applicable` |
| `legal_status` | text | WDPCA `STATUS`, as WDPCA writes it, such as `Designated` or `Proposed`. Filled since Management Units task 03. |
| `status_year` | integer, null | WDPCA `STATUS_YR`. Null where WDPCA writes 0. |
| `iucn_category` | text, null | CHECK as today |
| `governance_type` | text, null | WDPCA `GOV_TYPE` |
| `iso3` | text[] | WDPCA lists several countries for some sites |
| `realm` | text | |
| `source_id`, `source_release_id` | | Provenance (see 4.3) |
| `source_attributes` | jsonb | The raw source row, unvalidated |

**`recognition_details`** — one row per recognition.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id` | uuid PK, FK → `places` | |
| `designation` | text | WDPCA `DESIG_ENG` |
| `designation_type` | text | CHECK as on `conservation_area_details`. From WDPCA `DESIG_TYPE`. |
| `criteria` | text, null | WDPCA `INT_CRIT`, for example the World Heritage criteria |
| `iso3` | text[] | |
| `realm` | text | |
| `source_id`, `source_release_id`, `source_record_id`, `source_url`, `source_attributes` | | Provenance, as on `conservation_area_details` |

The place type says the scheme, so there is no `scheme` column. `inscribed_on` comes with WDPCA `STATUS_YR`. A place has at most one details row, in the table its type names.

**`ecoregion_details`** — one row per ecoregion.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id` | uuid PK, FK → `places` | |
| `biome` | text | RESOLVE `BIOME_NAME` |
| `realm` | text | RESOLVE `REALM`, for example `Afrotropic`. `place_summaries.realm` reads it. |
| `source_id`, `source_release_id`, `source_record_id`, `source_url`, `source_attributes` | | Provenance. `source_record_id` is `ECO_ID`. `source_attributes` is the raw row, colours included. |

The size is the current boundary's `area_km2`, as for every place. RESOLVE's `SHAPE_AREA` is in square degrees and is not used.

**`old_growth_details`**: `place_id` PK, `delineation_method`, `assessed_on`, `methodology_version`, provenance columns. The source can be a publication.

A trigger on each details table checks that the place's type has the matching `details_kind`.

### 4.2 Boundaries and quality

*In place* for `place_boundaries` since task 05 (`20261113100000_place_boundaries.sql`, `20261113110000_boundaries_readers.sql`). Each place has one current, approved boundary: its parcel's geometry. Task 05 gave each site a version 1 boundary. Task 05a superseded the 74 site unions with each parcel's own shape, as version 2 on the kept place and version 1 on the others. `qc_status`, the `stats_eligibility` columns, `set_stats_eligibility`, `boundary_checks`, and `stats_eligible_boundaries` are *in place* since Shaping Boundaries task 01 (`20261206100000_boundary_qc.sql`). `supabase/check_boundaries.py` measures the checks on a laptop and loads the findings, the `qc_status`, and the first eligibility: `eligible` when QC passed and the boundary is under the script's vertex cap. Its thresholds per place type and its cap are in the script. Shaping Boundaries task 03 (`20261208100000_boundary_review.sql`) added the `audit_row` trigger on `place_boundaries`, and `accept_boundary_qc` and `admin_boundary_list`, which task 03b dropped. Since task 03b (`20261209100000_plain_boundary_review.sql`), `qc_status` also allows `rejected`, and `review_boundary(boundary_id, verdict, note)` gives a current boundary one verdict, admin only: `count` (a `flagged` shape becomes `accepted`, then `eligible`; a note is needed unless QC `passed`), `fix` (`rejected` and `pending`), `leave_out` (`excluded`, with a note), or `undo` (`pending`, and an `accepted` or `rejected` status goes back to what the latest findings give). The places list filters on it: the list reads take `p_boundary_review` (`to_review`, `needs_fixing`, or `left_out`) and keep the place ids `boundary_review_place_ids(view)` returns, which reads the review columns as the owner and returns none to a non-admin. `boundary_review_notes(place_ids)`, admin only, gives each listed place its review, the checks that warn or fail, the vertex count, and the cap used. `check_boundaries.py load` keeps `accepted` and `rejected`, and never makes a `rejected` boundary eligible. Since task 05 (`20261211100000_replacement_boundary.sql`), `submitted_by`, `reviewed_by`, `submit_boundary`, `approve_boundary`, `reject_boundary`, and `proposed_boundary` are *in place*, with a unique index that allows one `proposed` boundary per place. The audit trigger also records a change to `review_status` or `is_current`, and an insert with `submitted_by`, without `geom`. `check_boundaries.py measure --unchecked` and `load --unchecked` check only the current boundaries still `unchecked`, such as an approved upload. Since task 06 (`20261212100000_edit_boundary.sql`), `current_boundary_shape` is *in place*, and `submit_boundary` takes the current boundary an edit was made from. Since Management Units task 05 (`20261220100000_boundary_source.sql`), `submit_boundary` also takes the source and its release, and a redrawn boundary keeps the superseded WDPCA version beside it (decision record 26). No separate `(place_id)` index: the version key and the unique current index both lead with `place_id`. The contract step is *done* since task 08 (`20261119100000_drop_old_reads.sql`): `places.geom`, `places.area_km2`, the bbox columns on `places`, their trigger and index, and the one-off backfill and merge functions of tasks 05 and 05a are dropped. `places` holds no geometry.

**`place_boundaries`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | New ids, never equal to a place id |
| `place_id` | uuid FK → `places` | |
| `version_number` | integer | Unique per place |
| `geom` | geometry(MultiPolygon, 4326) | Never granted to `anon` or `authenticated` |
| `area_km2` | double precision, generated | `st_area(geom::geography, true) / 1e6` |
| `bbox_west`, `bbox_south`, `bbox_east`, `bbox_north` | double precision | Filled by trigger, as today |
| `source_id`, `source_release_id`, `source_record_id`, `source_url` | | Provenance (see 4.3) |
| `derived_from_boundary_id` | uuid FK → `place_boundaries`, null | For a repaired or edited copy |
| `submitted_by` | uuid FK → `profiles`, null | |
| `review_status` | text | CHECK in `proposed`, `approved`, `rejected`, `withdrawn` |
| `reviewed_by` | uuid FK → `profiles`, null | `on delete set null` |
| `reviewed_at`, `review_note` | | |
| `is_current` | boolean | |
| `superseded_at` | timestamptz, null | |
| `qc_status` | text | CHECK in `unchecked`, `passed`, `flagged`, `accepted`, `rejected`. Default `unchecked`. `accepted` and `rejected` are an admin's verdict on the shape. |
| `stats_eligibility` | text | CHECK in `pending`, `eligible`, `excluded`. Default `pending`. |
| `stats_eligibility_reason`, `stats_eligibility_set_by`, `stats_eligibility_set_at` | | |

Constraints:

- `unique (place_id, version_number)`
- unique index `(place_id) where is_current`: at most one current boundary
- `check (not is_current or review_status = 'approved')`
- `check (review_status <> 'approved' or (st_isvalid(geom) and not st_isempty(geom)))`: only accepted boundaries must be valid. A proposed boundary may be invalid, so the problem can be recorded and repaired.
- `check (stats_eligibility <> 'eligible' or qc_status in ('passed', 'accepted'))`

Indexes: GiST on `geom`; `(place_id)`.

Intake accepts any non-empty polygonal geometry in EPSG:4326, made multi with `st_multi`. A repair never edits a row. It adds a new proposed version with `derived_from_boundary_id`.

The RPC `approve_boundary(boundary_id)` approves a proposed boundary and makes it current in one transaction, with `reviewed_by` and `reviewed_at`. It clears `is_current` on the previous boundary and sets `superseded_at`. It never changes `stats_eligibility`. A new current boundary starts `unchecked` and `pending`. `reject_boundary(boundary_id)` sets a proposed boundary `rejected`. `proposed_boundary(place_id)`, admin only, returns a place's proposed boundary with its area, point count, uploader, `derived_from_boundary_id`, and shape as GeoJSON. `current_boundary_shape(place_id)`, admin only, returns the current boundary's id, version, and point count, and its shape as GeoJSON only when it has at most 5,000 points, for editing on the map. No function returns a larger current shape.

**`boundary_checks`** — append-only findings.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `boundary_id` | uuid FK → `place_boundaries` | |
| `check_id` | text | e.g. `geometry_valid`, `small_components`, `holes`, `vertex_count` |
| `check_category` | text | CHECK in `technical`, `modelling`, `processing_cost` |
| `outcome` | text | CHECK in `pass`, `warn`, `fail` |
| `measured_value` | double precision, null | |
| `threshold_used` | double precision, null | |
| `checker_version` | text | QC code version, or `manual` |
| `checked_by` | uuid FK → `profiles`, null | Null for automated checks |
| `details` | jsonb | |
| `checked_at` | timestamptz | |

Index: `(boundary_id, check_id, checked_at desc)`.

The four starting checks:

| Check | Category | Effect |
| --- | --- | --- |
| `geometry_valid`: valid, not empty, polygonal | technical | `fail` blocks approval |
| `small_components`: number of parts, and the share of parts below a size set per place type | modelling | `warn` sets `qc_status` to `flagged` |
| `holes`: number of interior rings, and the share of tiny holes | modelling | `warn` sets `flagged` |
| `vertex_count`: a stand-in for processing cost | processing_cost | Does not change `qc_status`. It informs `stats_eligibility` only. |

Thresholds are set per place type in the QC code, which is versioned. Each row records the threshold and version it used. A later check is a new `check_id`. No schema change is needed.

**`stats_eligible_boundaries`** — the only place the Stats Pipeline reads from.

```sql
create view stats_eligible_boundaries
with (security_invoker = true) as
select b.id as boundary_id, b.place_id, p.place_type_id, b.area_km2
from place_boundaries as b
join places as p on p.id = b.place_id
where b.is_current
  and b.stats_eligibility = 'eligible'
  and p.publication_status = 'published';
```

`is_current` implies approved and valid, through the constraints. Draft, withdrawn, and merged places are left out. A merged place's survivor has its own boundary. A run that needs draft places selects them explicitly and records that in its `selection`.

### 4.3 Sources and licences

*In place* for `licences`, `sources`, and `source_releases` since task 03 (`20261111100000_sources.sql`). The provenance columns come with the tables that carry them, in later tasks. Molding Places task 04 (`20261124100000_place_images.sql`) added the photograph licences, `cc0-1.0`, `public-domain`, and `cc-by` and `cc-by-sa` in versions 2.0, 2.5, 3.0, and 4.0, and the sources `wikimedia-commons` (`platform`) and `sooty-earth-contributors` (`contributors`). Ecoregions task 01 added the source `resolve-ecoregions` (`dataset`, licence `cc-by-4.0`) and its release `2017`.

**`licences`**: `id` text PK (e.g. `cc-by-4.0`), `title`, `url` (null when the licence has no public text), `requires_attribution`, `share_alike`, `allows_commercial`, `allows_reuse` (default true).

Since Backlog Bits task 08 (`20261222100000_restricted_photo_licences.sql`), two photograph licences have `allows_reuse` false and no URL: `used-with-permission`, where the rights holder allowed Nature Watch to show the photograph, and `all-rights-reserved`, shown with credit and no permission beyond that. Only an upload (`sooty-earth-contributors`) with an `http` or `https` `source_url`, its source page, can carry one: `add_place_image()` refuses anything else.

Since Central African Units task 02 (`20261224100000_contributed_sources.sql`), the licence `published-with-permission` (no URL, attribution required, `allows_reuse` true) covers boundary files whose publishers allowed Nature Watch to publish and redistribute them. It is the licence of the sources `car-sdat-2026` (the 2026 land-use plan of eastern Central African Republic) and `ssd-nuf-nord-ubangi` (the proposed Nord-Ubangi units). `supabase/load_contributed.py` loads their units from the match files in `supabase/contributed/`. A unit that matches a WDPCA place is a new boundary version of it, through `submit_boundary`. Any other unit is a new place, inserted as the owner with its `conservation_area_details` and a version 1 boundary from that source, keyed by `source_record_id`.

**`sources`** — anything a record can come from.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | e.g. `wdpca`, `resolve-ecoregions`, `glad-cropland`, `khan-2026`, `wikimedia-commons`, `inaturalist`, `sooty-earth-contributors` |
| `source_kind` | text | CHECK in `dataset`, `publication`, `platform`, `contributors` |
| `title`, `publisher`, `url` | text | |
| `doi`, `authors`, `published_year` | | For publications |
| `citation` | text, null | For sources without releases |
| `licence_id` | text FK → `licences`, null | Default licence |
| `described_by_source_id` | text FK → `sources`, null | A dataset's paper, e.g. GLAD cropland → Khan et al. 2026 |

**`source_releases`** — the existing `sources` table, renamed, with its ids kept. Only for sources that publish versions.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `source_id` | text FK → `sources` | |
| `version_label` | text | e.g. `October 2026` |
| `released_on` | date | Was `release_month`. First of the month for WDPCA. |
| `accessed_on` | date, null | |
| `download_url`, `checksum` | text | As today |
| `citation` | text | WDPCA's citation names the month, so it lives here |

Unique: `(source_id, version_label)`, `(id, source_id)` for the composite foreign key.

**The provenance columns.** Every table that needs provenance has the same four columns:

| Column | Notes |
| --- | --- |
| `source_id` text not null, FK → `sources` | |
| `source_release_id` uuid null | Composite FK `(source_release_id, source_id)` → `source_releases (id, source_id)`, so a release always belongs to its source |
| `source_record_id` text null | SITE_ID, `File:…jpg`, an observation id |
| `source_url` text null | The record's own page |

Examples: a WDPCA boundary fills all four. A boundary from a paper has a publication source and no release. A Commons image has `wikimedia-commons` and its file name. A user upload has `sooty-earth-contributors` and `uploaded_by`.

### 4.4 Stats

*In place* since task 07 (`20261118100000_stats.sql`, `20261118110000_stats_backfill.sql`) for `stats`, `stat_methods`, `sprouts`, `stat_runs`, `place_stats`, `stat_selections`, and `place_stats_preferred`. The 941 cropland facts are 2,823 `place_stats` rows of one run, on each place's version 1 boundary. `place_stats` is append-only by grant: `service_role` can select and insert only. A trigger refuses a boundary of another place. Since Stats Ledger task 05 (`20261220110000_ledger_stats.sql`, `20261223100000_crops_percent_materialized.sql`, `20261223110000_stats_by_place.sql`), `sprout_sources`, `stat_run_issues`, `place_stats_selected`, and `place_crops_percent` are *in place*, with the 21 ledger sprouts, the method `area-weighted-ledger-v1`, and one stat a band in km². The first ledger run (21 December 2026) stored 4,436,043 rows: 87 for each of 50,989 boundaries, in 21 runs. Every stat and period selects the ledger, including 2024 cropland, which until then selected the 22 October 2026 run on `cropland-2024-v1` (941 South Africa places). That run's rows stay, unselected. `stat_selections.selected_by` comes with the first screen that changes a selection. Task 08 dropped `facts` and `backfill_place_stats_from_facts()` after checking every fact was stored as the same three `place_stats`. The place profile reads `place_stats_preferred`.

**`stats`** — what is measured.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | e.g. `crops_area`, `crops_percent`, `valid_area`, `valid_coverage` |
| `title` | text | |
| `unit` | text | CHECK in `km2`, `percent`, `ratio`, `count`, … |
| `denominator_stat_id` | text FK → `stats`, null | The stat a percentage or ratio is of, when that stat is stored. `crops_percent` is of `crops_valid_area`. |
| `description` | text | |

**`stat_methods`** — `fact_methods`, renamed. `id` text PK with a version (`area-weighted-spheroid-v1`), `summary`.

**`sprouts`** — the layers Stats read.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | text PK | The recipe id and STAC collection id, e.g. `cropland-2024-v2` |
| `title` | text | |
| `period_start`, `period_end` | date | |
| `stac_href` | text | |

**`sprout_sources`** — every source a sprout reads. `sprout_id` FK → `sprouts`, `source_id` FK → `sources`, `source_release_id` null (composite FK as on `source_releases`), primary key `(sprout_id, source_id)`, timestamps. It replaced `sprouts.source_id` and `source_release_id`.

**`stat_runs`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `sprout_id` | text FK → `sprouts` | |
| `stat_method_id` | text FK → `stat_methods` | |
| `selection` | jsonb | What the run chose: all eligible, some types, some ids, or missing only |
| `boundary_count` | integer | |
| `code_version` | text | Git commit |
| `batch_job_id` | text, null | |
| `status` | text | CHECK in `running`, `succeeded`, `partial`, `failed`, `retracted` |
| `retracted_reason` | text, null | Required when retracted |
| `started_at`, `finished_at` | timestamptz | |

Unique: `(id, sprout_id, stat_method_id)` for the composite foreign key below.

**`place_stats`** — append-only. Rows are never updated or overwritten.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `stat_run_id` | uuid | |
| `sprout_id`, `stat_method_id` | text | Composite FK `(stat_run_id, sprout_id, stat_method_id)` → `stat_runs`, so they always match the run |
| `place_id` | uuid FK → `places` | |
| `boundary_id` | uuid FK → `place_boundaries` | |
| `stat_id` | text FK → `stats` | |
| `period_start`, `period_end` | date | |
| `value` | double precision | Full precision. Rounding is for display. |
| `calculated_at` | timestamptz | |

Unique: `(stat_run_id, boundary_id, stat_id, period_start)`. Indexes: `(stat_id, period_start, sprout_id, stat_method_id, boundary_id, calculated_at desc)` and `(place_id, stat_id, period_start)`. A load writes each boundary's rows together, so one stat for every place is scattered over the table: read it through the materialized `place_crops_percent`, not the views.

**`stat_run_issues`**: `stat_run_id`, `boundary_id`, `outcome` (`failed` or `skipped`), `reason`, `created_at`. Unique `(stat_run_id, boundary_id)`. Only problems are stored. Visitors read it; `service_role` inserts only. Old rows can be pruned.

**`stat_selections`** — which version the app shows.

| Column | Type | Notes |
| --- | --- | --- |
| `stat_id` | text FK → `stats` | PK with `period_start` |
| `period_start` | date | |
| `sprout_id`, `stat_method_id` | text FKs | |
| `selected_by`, `selected_at` | | |

**`place_stats_selected`** — the stored value the app shows. For each current boundary, stat, and period, it picks:

1. rows from the selected sprout and method, and no other. There is no fallback to an older sprout for places a new run missed, because mixing versions in one list misleads;
2. rows on the place's **current** boundary. After a boundary change the place shows "not calculated yet", and the old values stay in the table;
3. rows from runs that `succeeded` or were `partial`. Running, failed, and retracted runs are left out;
4. of those, the latest `calculated_at`. A rerun of ten places replaces only those ten.

```sql
create view place_stats_preferred
with (security_invoker = true) as
select distinct on (s.place_id, s.boundary_id, s.stat_id, s.period_start)
  s.place_id, s.boundary_id, s.stat_id, s.period_start, s.period_end,
  s.value, s.sprout_id, s.stat_method_id, s.stat_run_id, s.calculated_at
from place_stats as s
join stat_selections as sel
  on sel.stat_id = s.stat_id
  and sel.period_start = s.period_start
  and sel.sprout_id = s.sprout_id
  and sel.stat_method_id = s.stat_method_id
join stat_runs as r
  on r.id = s.stat_run_id and r.status in ('succeeded', 'partial')
join place_boundaries as b
  on b.id = s.boundary_id and b.is_current
order by s.place_id, s.boundary_id, s.stat_id, s.period_start, s.calculated_at desc;
```

A boundary belongs to one place, so leading with `place_id` changes no result. It lets a filter by place reach `place_stats` and its place index: the profile reads one place's stats in milliseconds.

**`place_stats_preferred`** — the view the profile reads: the rows of `place_stats_selected`, and a derived `crops_percent` row, `100 × crops_area / crops_valid_area` (0 when the valid area is 0), wherever both are selected for one sprout and period. The valid area joins on the place and the boundary.

**`place_crops_percent`** — a materialized view of the 2024 `crops_percent` from `place_stats_preferred`, one row a place (unique on `place_id`), for the list reads, filters, and charts. Read through the views, the 2024 percent of 51,000 places took 69 s. `refresh_place_crops_percent()` (security definer, `service_role` only) refreshes it concurrently. The stats load calls it; a hand change to the cropland selections, a run's status, or a current boundary reaches the list at the next refresh.

**`place_intact_percent`** — a materialized view, one row a place, with the latest year the `dominant_*` stats are selected for and the place's Intact percent in it from `place_stats_preferred`, `100 × (none + water) / every class`, as the profile's ring shows it (Stats Ledger task 10, `20261224110000_intact_filter.sql`). Where the classes add up to less than 90% of the counted boundary's `area_km2`, Hansen has no land data over most of the place (the high Arctic and remote oceanic islands), and the percent is `100 × (area − pressures) / area`, with `estimated` true (`20261224120000_intact_area_estimate.sql`). The profile computes the same from the area each year. A place with no dominant rows has no row. It is unique on `place_id`. `refresh_place_intact_percent()` (security definer, `service_role` only) refreshes it concurrently, and the dominant-pressure load calls it.

Move the selection to a new sprout only once its run covers the eligible boundaries.

**Dominant pressure.** Since Stats Ledger task 07 (`20261223120000_dominant_pressure.sql`), 11 sprouts `pressure-2015-v1` … `pressure-2025-v1`, one a year, each with every source of its inputs, and 14 stats `dominant_<class>_area` in km²: built, mines, oil and gas sites, power sites, dams, roads, railways, power lines, pipelines, water works, cropland, tree loss, water, and `none` (Old-growth). They use `area-weighted-ledger-v1`. Unlike the other ledger stats, the run stores only non-zero values: a place the run counted with no row for a class and year has 0 km² of it. A place with no rows at all either was not counted or lies wholly outside Hansen's land and water, as 27 places did in the run of 23 December 2026; `stat_run_issues` names the ones not counted. A place's classes in one year sum to its land and water area.

### 4.5 Relationships

*In place* since task 09 (`20261120100000_recognitions.sql`) for `place_relationship_types`, `place_relationships`, and `place_overlaps(place_id)`. `created_by` and `reviewed_by` are in place since Molding Places task 03 (`20261123100000_relationship_review.sql`), with `set_place_relationship(subject, type, object, status)`. It sets `proposed`, `confirmed`, or `rejected` on the active link, sets `retired_at` for `retired`, or adds a `manual` link. An `audit_row()` trigger records every change, and an admin select policy lets edit mode read every link. `object_coverage` was added beside `subject_coverage`: for `recognises` it is the share of the park inside the recognition, which decides whether a derived link is confirmed. `supabase/derive_recognises.py` writes the derived `recognises` links. Since Ecoregions task 02, `supabase/derive_ecoregion_links.py` derives `located_in` links from each published conservation area and recognition to each ecoregion it lies in, computed on a laptop from the current boundaries. For these links `subject_coverage`, the share of the park inside the ecoregion, decides confirmation: links at 10% or more are confirmed. Only these two kinds of link are derived.

**`place_relationship_types`**: `id` text PK, `label`, `inverse_label`, `is_symmetric`.

| `id` | Meaning | Symmetric |
| --- | --- | --- |
| `part_of` | An official administrative hierarchy: a province is part of a country | no |
| `located_in` | Lies wholly or partly within: a park in a country, a cross-border park in two countries | no |
| `recognises` | A recognition is about this place: a World Heritage Site recognises a park | no |
| `overlaps` | The boundaries meet, and a reviewer confirmed it matters | yes |

**`place_relationships`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `subject_place_id` | uuid FK → `places` | |
| `relationship_type_id` | text FK → `place_relationship_types` | |
| `object_place_id` | uuid FK → `places` | |
| `origin` | text | CHECK in `manual`, `imported`, `derived` |
| `status` | text | CHECK in `proposed`, `confirmed`, `rejected` |
| `subject_boundary_id`, `object_boundary_id` | uuid, null | For derived rows: the versions used |
| `subject_coverage` | double precision, null | Derived rows only: the share of the subject's area inside the object |
| `object_coverage` | double precision, null | Derived rows only: the share of the object's area inside the subject |
| `source_id`, `source_release_id` | | Provenance |
| `created_by`, `reviewed_by` | uuid FK → `profiles`, null | |
| `retired_at` | timestamptz, null | |

Constraints:

- `check (subject_place_id <> object_place_id)`
- `check ((subject_coverage is null and object_coverage is null) or origin = 'derived')`
- a derived row records both boundary versions
- unique index `(subject_place_id, relationship_type_id, object_place_id) where retired_at is null`
- for symmetric types, a trigger requires `subject_place_id < object_place_id`, so "A overlaps B" and "B overlaps A" cannot both exist
- for asymmetric types, a trigger refuses the reverse of an active row

Examples:

| Subject | Type | Object | Shown on the object's profile |
| --- | --- | --- | --- |
| Kruger National Park | `located_in` | South Africa | contains Kruger National Park |
| Forest Massif of Odzala-Kokoua (WHS) | `recognises` | Odzala-Kokoua National Park | is recognised by the World Heritage Site |
| Sangha Trinational (WHS) | `recognises` | Lobéké, Dzanga-Sangha, Nouabalé-Ndoki | three rows. Each park shows the site. |
| A Ramsar site | `recognises` | A park it partly covers | is recognised by the Ramsar site |

**No relationship means stats can be added up.** Places in the same country can overlap or leave gaps. A total across places is its own calculation on a spatial union, or a stat of the parent's own boundary.

Spatial overlap is found on demand by an admin-only function, `place_overlaps(place_id)`, using the GiST index. Since Shaping Boundaries task 02 (`20261207100000_overlaps_on_pieces.sql`) it cuts both shapes into pieces of at most 256 vertices and sums the areas of the pieces that meet, through a GiST index on a temporary table, so its memory stays bounded on any boundary. It returns each overlapping published place with the shared area and both coverages. It is not stored. A reviewer's decision is stored: `confirmed` keeps the link, `rejected` stops it being suggested again.

*In place* since Shaping Boundaries task 04 (`20261210100000_overlap_review.sql`) for the overlap review. `supabase/derive_overlaps.py` derives `overlaps` links between published conservation areas, computed on a laptop like `derive_recognises.py compute`, and loads the pairs at or above a share of the smaller place as derived, `proposed` rows. On 28 November 2026 it loaded 4,302 pairs at 50%, leaving out 950 places that share one placeholder boundary. `review_overlap(link_id, decision, hide_place_id)` gives an active link one decision: `keep` (`confirmed`), `not_related` (`rejected`), or, for an `overlaps` link between two conservation areas, a decision about the given end, or `undo`, which puts a reviewed derived link back to `proposed` and reverses the decision. Since Management Units task 01 those are `replaced` (`confirmed`, and the given end withdrawn and its current boundary `excluded`, both with the reason `replaced_by_reason()` gives: "Replaced by <name>"), which took the place of `same_place`, and `additional_designation` (`confirmed`, and the given end's `area_role` set). Both need the other end to be a published management unit. Since Management Units task 04, `supabase/apply_area_rules.py` makes these decisions in bulk from a country's rules file, through `review_overlap` as an admin. The places list filters by kind of proposed link through `overlap_review_place_ids(view)`, a private `security definer` helper that returns no ids to a non-admin, and the six list reads' `p_overlap_review`. `overlap_review_notes(place_ids, view)` gives each card its count of proposed links and the largest share.

### 4.6 People, images, audit

*Deferred.* `place_tagline_suggestions` waits with tagline suggestions, on ice since 16 November 2026 ([Molding Places](../archive/parcels/molding-places.md)). Only admins sign in at first. Contributor policies come with contributors.

*In place* since Molding Places task 01 (`20261121100000_people_and_audit.sql`) for `profiles`, `user_roles`, `has_role()`, and `audit_log`. A trigger on `auth.users` creates each profile. A signed-in user reads only their own profile and roles, and only an admin reads `audit_log`. Roles are granted by the owner with a one-off statement, so no email or user id is in a migration. `audit_row(key columns…)` is the one trigger function for audited tables. An argument that starts with `-` names a column left out of `old_values` and `new_values`. It is on `user_roles`, `place_curations`, `place_relationships`, `images`, `place_images`, and `place_attention` so far, on `places` for changes to `publication_status` and the withdrawal reason and note only, and on `place_boundaries` for changes to `qc_status`, `stats_eligibility`, and `stats_eligibility_reason` only, without `geom` (Shaping Boundaries task 03), so importer writes are not logged. `actor` is null for statements the owner or a pipeline runs.

*In place* since Molding Places task 02 (`20261122100000_place_curations.sql`) for `place_curations`, with `updated_at` too. Admins write it only through `curate_place(place_id, values jsonb)`: the keys of `values` are the fields to change, and a null or blank value resets one. The row is deleted once every value is null. `place_designations()` lists the designations published places show, with their counts, for edit mode to suggest. CHECKs keep the tagline to one line of at most 120 characters, the description to at most 2,000, and `iso3` to three-letter codes. Visitors read the rows of published places.

*In place* since Molding Places task 04 (`20261124100000_place_images.sql`) for `images` and `place_images`, both with `created_at` and `updated_at`. `images` also has a unique index on `(source_id, source_record_id)` where the record id is set, so a Commons file (`File:…`) is stored once. `place_images` has `alt_text` not null, a unique index on `place_id` where `is_primary`, and an index on `image_id`. Uploads go to the public Storage bucket `place-images` at `uploads/<sha256>.<ext>`: JPEG, PNG, or WebP, at most 10 MB, written only by admins through Storage policies. A Commons photograph is linked by `external_url`, not copied. Admins write the tables only through `add_place_image(place_id, image jsonb)`, which stores an image or reuses the one with the same `sha256` or Commons file and links it as `approved`, `link_place_image(place_id, image_id)`, which links an approved image of another place, `set_place_image(place_id, image_id, values jsonb)`, which changes `status`, `caption`, `alt_text`, or `is_primary`, and `order_place_images(place_id, image_ids[])`. Since `20261213100000_relink_photos.sql`, adding or linking a photograph that the place has as `suggested`, `withdrawn`, or `rejected` approves that link. Only an approved link refuses a second one. Visitors read approved links of published places and the active images they point to. Admins read every row. `audit_row()` is on both tables.

*In place* since Molding Places task 05 (`20261125100000_photo_queue.sql`): a place with approved photographs always has a main one. `place_images_insert` makes a new link main when the place has none, `set_place_image` does so on approval, and when the main link is rejected the private `place_images_settle_main(place_id)` makes the first approved link by `gallery_position` main. The migration applied that rule to the links already stored. The same migration adds `photo_queue(limit, offset)`, which returns each published place with `suggested` photographs, its display name, type, countries, and area from `place_summaries`, how many are suggested, and the total, for admins only. `supabase/suggest_photos.py` writes suggested links with `suggested_by_pipeline` `suggest_photos/1`, a `suggestion_score`, and `uploaded_by` null on the images it adds (supabase/README.md).

*In place* since Molding Places task 06 (`20261126100000_place_cleanup.sql`) for withdrawing and flagging places (record 24). Admins withdraw a published place with a reason, or restore it, only through `set_place_publication(place_id, status, reason, note)`. It moves a place between `published` and `withdrawn` only. `withdrawn_place_ids()` returns the ids of withdrawn places to anyone, so the map hides them before the tiles are rebuilt. `place_summaries` holds withdrawn places too, which row security shows to admins only, so an admin can open one. `listed_places`, every list read, and the Stats Pipeline stay published only. Admin-only select policies on `places`, `place_boundaries`, the details tables, `place_source_ids`, and `place_curations` make that work. **`place_attention`**: `place_id` uuid PK → `places` `on delete cascade`, `reason` text not null, at most 80 characters, `note` at most 500 characters, `flagged_by` → `profiles` `on delete set null`, `created_at`, `updated_at`. A row exists only while the place is flagged. Admins read it and write it only through `set_place_attention(place_id, reason, note)`, where a null reason clears the flag. `place_status_reasons(kind)` returns the withdrawal or attention reasons in use with their counts, most used first, for the reason fields to suggest. `admin_place_list(kind, limit, offset)` lists the flagged or the withdrawn places by name, with the reason, the note, and the total. `photo_queue` keeps to published places. Wayfinding task 05a drops `photo_queue`: the places list's photo filter replaced it. Since Shaping Boundaries task 03b the screen calls withdrawing **Hide from map**, restoring **Show on map**, and flagging **Flag for follow-up**, and the lists **Hidden** and **Follow-up**. The stored values keep their names.

**`profiles`**: `id` uuid PK, FK → `auth.users` `on delete cascade`, `display_name`. References to a profile from review columns use `on delete set null`, so a deleted account leaves "former user".

**`user_roles`**: `user_id` FK → `profiles`, `role` CHECK in `contributor`, `editor`, `admin`. PK `(user_id, role)`. The helper `has_role(role text)` is `security definer` and `stable`.

Supabase Auth does all sign-in. There are no password, session, or identity tables of our own. `auth.identities` already maps sign-in providers to users.

**`images`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `storage_path` | text, null | Supabase Storage, for uploads and cached copies |
| `external_url` | text, null | CHECK: one of the two is set |
| provenance columns | | `source_id`, `source_release_id`, `source_record_id`, `source_url` |
| `creator_name`, `credit_text` | text | Who holds the rights, and how to credit them |
| `licence_id` | text FK → `licences` | |
| `uploaded_by` | uuid FK → `profiles`, null | Who added it. Null for pipelines. |
| `sha256` | text, unique | Stops the same file being stored twice |
| `width`, `height` | integer | |
| `image_status` | text | CHECK in `active`, `removed`. A removal applies everywhere. |

**`place_images`** — links an image to a Place. One image can link to many Places.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id`, `image_id` | uuid | PK `(place_id, image_id)` |
| `status` | text | CHECK in `suggested`, `approved`, `rejected`, `withdrawn` |
| `suggested_by_user` | uuid FK → `profiles`, null | |
| `suggested_by_pipeline` | text, null | Pipeline name and version |
| `suggestion_score` | double precision, null | |
| `suggested_from_place_id` | uuid FK → `places`, null | `on delete set null`. A suggestion borrowed from a place inside this one. Since Wayfinding task 05b (`20261203100000_photo_suggested_from.sql`). |
| `reviewed_by`, `reviewed_at`, `review_note` | | |
| `caption`, `alt_text` | text | |
| `is_primary` | boolean | Unique per place where true. CHECK: only when `approved`. |
| `gallery_position` | integer, null | |

**Where a restricted photograph is shown.** A photograph whose licence has `allows_reuse` false is shown only on the profiles of the places it was added to, in the Nature Watch app, with its creator, its source page and the licence title. The trigger `place_images_restricted` refuses to link it to a second place, whoever adds the link: an admin, **Use here**, or a suggestion pipeline. The app does not offer it in **From recognitions** or **From conservation areas**. It is never put in an export, a download or an API meant for reuse. A future export of photographs must leave these out.

`species_images` will have the same shape.

**`photo_refusals`** — a Commons file an admin rejected for a place, kept after the rejected link is purged, so a pipeline does not suggest it again.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id` | uuid FK → `places` | `on delete cascade` |
| `commons_title` | text | `File:…`, as `images.source_record_id`. PK `(place_id, commons_title)`. |
| `refused_at` | timestamptz | |

*In place* since Wayfinding task 05a (`20261202100000_photo_queue_and_licences.sql`). `purge_rejected_photos()` deletes the links rejected more than 30 days ago (by `reviewed_at`). It first writes a `photo_refusals` row for each Commons file, then deletes each Commons image no link uses any more. An upload's `images` row stays, as it names its object in Storage. It returns how many links and images it deleted and how many refusals it added. An admin, `service_role`, or the owner may run it. `supabase/suggest_photos.py load` runs it first. Admins read `photo_refusals`. Only the purge and `service_role` write it. The same migration adds a `licences` row for CC BY and BY-SA 1.0 and for every jurisdiction port CC published of versions 1.0 to 3.0, such as `cc-by-sa-3.0-de` (192 rows). 2.1 exists only as ports.

**`place_curations`** — curated values that the app shows in place of the source values (record 22). One row per place. Every value column is nullable, and null means the source value is shown.

| Column | Type | Notes |
| --- | --- | --- |
| `place_id` | uuid PK, FK → `places` | |
| `display_name` | text, null | Shown instead of `places.name`. Search still finds the source name. |
| `tagline` | text, null | One line: a memorable, unique fact about the place |
| `description` | text, null | |
| `designation` | text, null | Shown instead of the details table's `designation` |
| `iso3` | text[], null | Shown instead of the details table's `iso3` |
| `updated_by` | uuid FK → `profiles`, null | `on delete set null` |

**`place_tagline_suggestions`** — taglines drafted by a pipeline, waiting for review (record 23).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `place_id` | uuid FK → `places` | |
| `text` | text | |
| `source_url` | text | The page the tagline is drawn from |
| `quoted_support` | text | The sentence from that page that supports it |
| `suggested_by_pipeline` | text | Pipeline name, version, and model |
| `status` | text | CHECK in `suggested`, `approved`, `rejected` |
| `reviewed_by`, `reviewed_at` | | |

Approving copies the text, as the reviewer edited it, into `place_curations.tagline`.

**`audit_log`**: `id` bigint identity, `table_name`, `row_id`, `action`, `actor` (from `auth.uid()`), `changed_at`, `old_values` jsonb, `new_values` jsonb. Filled by trigger on `places`, `place_curations`, `place_boundaries` (without `geom`), `place_source_ids`, `place_relationships`, `images`, `place_images`, `place_tagline_suggestions`, `user_roles`, `stat_selections`, `layer_corrections`, `dam_edits`. Each trigger is added with the first screen that edits its table. Not on `place_stats` or `boundary_checks`, which are append-only already.

### 4.7 Corrections

*In place* since Corrections task 01 (`20261204100000_corrections.sql`). An admin records that a layer is wrong inside a polygon. A correction is an overlay: the sprout is not edited, and only approved corrections are applied. Which actions and values a layer accepts is in its `corrections` block in `layers.json`, which the form follows. The database checks only the rules every layer shares. The cropland tiles of 2015–2024 apply the approved crop corrections of a frozen snapshot ([Crop Years](../archive/parcels/crop-years.md)). Applying corrections to stats belongs to the [Stats Ledger](../archive/parcels/stats-ledger.md).

**`layer_corrections`**

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `layer_id` | text | The catalog layer id. No FK: the catalog is not in the database. |
| `layer_version` | text, null | The catalog `source.version` when submitted |
| `geom` | geometry(MultiPolygon, 4326) | GiST index. Valid, not empty, at most 5,000 vertices. |
| `years` | integer[] | Not empty |
| `action` | text | CHECK in `remove`, `add`, `reclassify` |
| `value` | jsonb, null | An object of the values the catalog asks for on the action, such as `{"share": 0.5}`, `{"level": 3, "surface": 1}`, or `{"kind": "reservoir"}` on a Water remove. Null when the action asks for none. |
| `note` | text, null | At most 1,000 characters |
| `ground_instead` | text, null | On a `remove` only: what the ground is instead, trimmed, 1–60 characters. Free text; `correction_ground_values()` offers the starting list, then the stored values. |
| `photo_paths` | text[] | Object paths in the private Storage bucket `correction-photos` |
| `review_status` | text | CHECK in `submitted`, `approved`, `rejected`. Default `submitted`. Index with `layer_id`. |
| `submitted_by`, `reviewed_by` | uuid FK → `profiles`, null | `on delete set null` |
| `reviewed_at`, `review_note` | | Review note at most 500 characters |
| `created_at`, `updated_at` | timestamptz | |

Admins write it only through `submit_correction(layer_id, layer_version, geojson, years, action, value, note, ground_instead)`, which reads a GeoJSON Polygon or MultiPolygon and returns the new id, and `review_correction(id, status, note)`, which approves or rejects a correction, or sets it back to `submitted`, and `set_correction_photos(id, paths)`, which replaces `photo_paths` with at most 6 paths, each `<id>/<file>` (since task 03, `20261205100000_correction_queue.sql`). `edit_correction_shape(id, geojson)` replaces the shape, checked as on submit, and sets the correction back to `submitted`, clearing its review (since Backlog Bits task 06, `20261221100000_correction_shape_and_ground.sql`). Only admins read it, directly or through `admin_correction_list(statuses, limit, offset)`, which returns the corrections with any of the statuses, newest first, with `ground_instead`, each polygon as GeoJSON and the total, and `correction_ground_values()`, the values offered for `ground_instead`. The bucket `correction-photos` is private: JPEG, PNG, or WebP, at most 10 MB, and only admins read and write it. `audit_row()` is on the table.

### 4.8 Dams

*In place* since Dam Years task 02 (`20261214120000_dams.sql`). One row per dam that has a name, a year or Global Dam Watch data. A dam is its reservoir: its walls and its one point share its `dam_id` in the water tiles, which carry only `dam_id`, `since`, `barrier`, `named` and `area_km2`. A click reads the row. The naturewatch-analysis build (`dams/load.py`) loads the table as the owner. The year order, the match rules and the barrier rule are in the `dam-records-v1` recipe there.

**`dams`**

| Column | Type | Notes |
| --- | --- | --- |
| `dam_id` | text PK | `gdw:<GDW_ID>`, else `osm:` and the OpenStreetMap type letter and id of the reservoir, else of the wall |
| `name`, `other_names` | text, text[] | |
| `river`, `iso3` | text, null | |
| `since` | integer, null | The year built, from the first source that has one |
| `before_year` | integer, null | A Global Dam Watch "built before" year, only when there is no `since` |
| `year_source` | text FK → `sources`, null | Set exactly when `since` or `before_year` is |
| `year_url` | text, null | The dam's page in its year source |
| `barrier` | text | CHECK in `full`, `partial`, `offstream`, `unknown` |
| `height_m`, `capacity_mcm`, `power_mw` | numeric, null | Capacity in million m³ |
| `main_use`, `operator`, `owner` | text, null | |
| `wikipedia` | text, null | English article URL |
| `created_at`, `updated_at` | timestamptz | |

Everyone reads it. A load writes it as the owner, and an approved dam edit changes it. It has no audit trigger, as a load replaces every row. The migration adds the year sources `global-dam-watch`, `openstreetmap`, `dws-registered-dams`, `usace-nid` and `nve-dams` (`wikidata` was there), and the licences `odbl-1.0` and `nlod-1.0`.

**`dam_edits`**

*In place* since Dam Years task 04 (`20261217100000_dam_edits.sql`). A year or barrier an admin set for a dam. The naturewatch-analysis merge puts approved edits before every source, and its load stops when they are not in the file.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid PK | |
| `dam_id` | text | No FK: a load replaces every `dams` row, and most dams have none |
| `field` | text | CHECK in `since`, `barrier` |
| `value` | text | A year from 1 to 2100, or a `dams.barrier` value |
| `source_url`, `note` | text, null | A year needs a link, a barrier a link or a note |
| `lon`, `lat` | float | Where the dam was clicked, for the review list |
| `barrier_shown` | text | The barrier on the card when edited. A dam without a row has it only in the tiles. |
| `replaced` | jsonb, null | While approved: the `dams` values the edit replaced, `{}` when the dam had no row |
| `review_status`, `submitted_by`, `reviewed_by`, `reviewed_at`, `review_note` | | As in `layer_corrections` |
| `created_at`, `updated_at` | timestamptz | |

At most one edit per dam and field is approved (unique partial index). Admins write it only through `submit_dam_edit(…, approve)` and `review_dam_edit(id, status, note)`, which keep the `dams` row in step: approving writes the value, gives a dam without a row one, and rejects the older approved edit; setting back restores `replaced`, or deletes a row that held only edits. Only admins read it, directly or through `admin_dam_edit_list(statuses, limit, offset)`. Everyone can call `approved_dam_edits()`, which returns `dam_id`, `field` and `value` of the approved edits as one JSON array. `audit_row()` is on the table.

## 5. Diagrams

### Places and boundaries

```mermaid
erDiagram
  place_categories ||--o{ place_types : groups
  place_types ||--o{ places : types
  places ||--o{ place_boundaries : "has versions"
  places ||--o{ place_source_ids : "known in sources as"
  places ||--o| conservation_area_details : details
  places ||--o| recognition_details : details
  places ||--o| old_growth_details : details
  places |o--o{ places : "merged into"
  place_boundaries ||--o{ boundary_checks : "checked by"
  place_boundaries |o--o{ place_boundaries : "derived from"

  places {
    uuid id PK
    text name
    text place_type_id FK
    text publication_status
    uuid merged_into_place_id FK
  }
  place_boundaries {
    uuid id PK
    uuid place_id FK
    int version_number
    geometry geom
    float area_km2
    text review_status
    bool is_current
    text qc_status
    text stats_eligibility
  }
  boundary_checks {
    uuid id PK
    uuid boundary_id FK
    text check_id
    text check_category
    text outcome
    text checker_version
  }
  place_source_ids {
    uuid id PK
    uuid place_id FK
    text source_id FK
    text id_kind
    text source_record_id
    text match_status
  }
  place_types {
    text id PK
    text place_category_id FK
    text details_kind
  }
  place_categories {
    text id PK
  }
  conservation_area_details {
    uuid place_id PK
    text protection_kind
    text designation
    text iucn_category
  }
  recognition_details {
    uuid place_id PK
    text designation
    text criteria
  }
  old_growth_details {
    uuid place_id PK
    text delineation_method
  }
```

### Sources

```mermaid
erDiagram
  licences ||--o{ sources : "default licence"
  sources ||--o{ source_releases : "released as"
  sources |o--o{ sources : "described by"
  sources ||--o{ place_boundaries : provenance
  source_releases |o--o{ place_boundaries : provenance
  sources ||--o{ images : provenance
  sources ||--o{ sprout_sources : provenance
  sprouts ||--o{ sprout_sources : reads
  sources ||--o{ place_source_ids : "id space"

  sources {
    text id PK
    text source_kind
    text title
    text doi
    text licence_id FK
  }
  source_releases {
    uuid id PK
    text source_id FK
    text version_label
    date released_on
    text checksum
    text citation
  }
  licences {
    text id PK
    text url
  }
```

### Stats

```mermaid
erDiagram
  stats ||--o{ place_stats : measures
  stat_methods ||--o{ stat_runs : uses
  sprouts ||--o{ stat_runs : reads
  stat_runs ||--o{ place_stats : writes
  stat_runs ||--o{ stat_run_issues : reports
  place_boundaries ||--o{ place_stats : "calculated on"
  places ||--o{ place_stats : for
  stats ||--o{ stat_selections : "shown as"
  sprouts ||--o{ stat_selections : selected
  stat_methods ||--o{ stat_selections : selected

  place_stats {
    uuid id PK
    uuid stat_run_id FK
    uuid boundary_id FK
    uuid place_id FK
    text stat_id FK
    date period_start
    float value
  }
  stat_runs {
    uuid id PK
    text sprout_id FK
    text stat_method_id FK
    jsonb selection
    text status
  }
  stat_selections {
    text stat_id PK
    date period_start PK
    text sprout_id FK
    text stat_method_id FK
  }
  sprouts {
    text id PK
    date period_start
    text stac_href
  }
  stats {
    text id PK
    text unit
    text denominator_stat_id FK
  }
  stat_methods {
    text id PK
  }
  stat_run_issues {
    uuid stat_run_id FK
    uuid boundary_id FK
    text outcome
  }
```

### Relationships, images, people

```mermaid
erDiagram
  places ||--o{ place_relationships : subject
  places ||--o{ place_relationships : object
  place_relationship_types ||--o{ place_relationships : types
  places ||--o{ place_images : shows
  images ||--o{ place_images : "used in"
  licences ||--o{ images : licenses
  profiles ||--o{ user_roles : has
  profiles |o--o{ images : uploaded
  profiles |o--o{ place_boundaries : "submitted or reviewed"
  profiles |o--o{ layer_corrections : "submitted or reviewed"
  profiles |o--o{ dam_edits : "submitted or reviewed"

  place_relationships {
    uuid id PK
    uuid subject_place_id FK
    text relationship_type_id FK
    uuid object_place_id FK
    text origin
    text status
    float subject_coverage
    float object_coverage
  }
  place_relationship_types {
    text id PK
    bool is_symmetric
  }
  images {
    uuid id PK
    text storage_path
    text licence_id FK
    uuid uploaded_by FK
    text image_status
  }
  place_images {
    uuid place_id PK
    uuid image_id PK
    text status
    bool is_primary
  }
  profiles {
    uuid id PK
    text display_name
  }
  user_roles {
    uuid user_id PK
    text role PK
  }
  layer_corrections {
    uuid id PK
    text layer_id
    text action
    text review_status
    uuid submitted_by FK
  }
  dam_edits {
    uuid id PK
    text dam_id
    text field
    text value
    text review_status
    uuid submitted_by FK
  }
```

## 6. Access and row-level security

| Who | Can |
| --- | --- |
| `anon` (visitors) | Read published places, their current boundary's attributes (never `geom`), details, relationships, approved images, sources, licences, stats definitions, and preferred stats |
| `authenticated` contributor | Everything a visitor can. Submit boundaries and images through RPCs. Read their own submissions. |
| editor, admin | Act through `security definer` RPCs that check `has_role()` |
| Pipelines | Their own login roles with only the grants they need: the importer writes places and boundaries, the Stats writer writes stats tables and reads eligible boundaries. Not `postgres`. |

Rules:

- **`geom` is never granted** to `anon` or `authenticated`. Grants on `place_boundaries` list the other columns. Map shapes come from PMTiles. `place_bounds` reads the bbox columns.
- **Every table**: enable RLS, `revoke all … from public, anon, authenticated`, then grant what is needed. Supabase grants new objects in `public` to `anon` and `authenticated` by default.
- **Every function**: `revoke execute … from public`, then grant to the roles that need it. Postgres grants new functions to `public`.
- **Privileged RPCs** (`curate_place`, `set_place_relationship`, `add_place_image`, `link_place_image`, `set_place_image`, `order_place_images`, `purge_rejected_photos`, `set_place_publication`, `set_place_attention`, `place_status_reasons`, `admin_place_list`, `submit_correction`, `review_correction`, `set_correction_photos`, `admin_correction_list`, `submit_dam_edit`, `review_dam_edit`, `admin_dam_edit_list`, `approve_boundary`, `set_stats_eligibility`, `review_boundary`, `boundary_review_notes`, `confirm_source_match`, `review_overlap`, `overlap_review_notes`, `set_area_role`, `submit_boundary`, `reject_boundary`, `proposed_boundary`, `current_boundary_shape`): `security definer`, `set search_path = ''`, check `has_role()` inside, execute granted to `authenticated` only.
- **Views** use `security_invoker = true`. Supabase's linter flags views that run as their owner. The tables under each view need their own public policy.
- **Policies** wrap `auth.uid()` as `(select auth.uid())` so it runs once per query. Columns used in policies are indexed.

Public read policies:

| Table | `select` using |
| --- | --- |
| `places` | `publication_status = 'published'` |
| `place_boundaries` | `is_current and exists (select 1 from places p where p.id = place_id and p.publication_status = 'published')`. Check with `explain analyze` on the list query. |
| details tables, `place_relationships` | the place is published, and for relationships `status = 'confirmed'` |
| `place_images`, `images` | `status = 'approved'` and `image_status = 'active'` |
| `sources`, `source_releases`, `licences`, `dams`, `place_types`, `place_categories`, `stats`, `stat_methods`, `sprouts`, `stat_runs`, `stat_selections`, `place_stats` | `true` |

Boundaries are submitted through `submit_boundary(place_id, geojson, source_url, derived_from_boundary_id, source_id, source_release_id)`, not a table insert. PostGIS does not read GeoJSON on insert. The RPC is admin only for now. It takes a Polygon or MultiPolygon of at most 100,000 points in longitude and latitude, refuses an empty or invalid shape with the reason, and stores it as the place's next version, `proposed`, with `submitted_by` and the source, `sooty-earth-contributors` by default. Any other source must exist, and needs a licence unless it is `wdpca`. A `wdpca` boundary must name a WDPCA boundary of the place as the one it was cut from, and takes its release and record id. A given release must belong to the source. It refuses a place without a current boundary or with a proposed one, and returns only the id. A shape edited on the map names the boundary it was edited from, which must be the place's current one (or for `wdpca`, any WDPCA boundary of the place), and it is stored in `derived_from_boundary_id`. An upload leaves it null.

### Frontend calls and their targets

| Call in `places/api.ts` until task 08 | Target since task 08 |
| --- | --- |
| `from('protected_areas')` | `place_summaries` view: places with their current boundary's `area_km2` and bbox, details, and release |
| `from('facts')` | `place_stats_preferred` |
| `rpc('protected_area_window')`, `protected_area_rank`, `protected_area_window_count`, `protected_area_filter_stats` | `place_window`, `place_rank`, `place_window_count`, `place_filter_stats`, with the place type `conservation_area` |
| `rpc('place_bounds')` | `place_bounds`, reading the current boundary's bbox |

*In place* since task 05b (`20261116100000_generic_place_reads.sql`) for `place_summaries`, `place_window`, `place_rank`, `place_filter_stats`, and `place_bounds`, together with `place_window_count`, `place_kept_ids`, `place_matched`, and `places_in_extent`. `listed_places` holds the conservation area list rule (terrestrial, at least 10 km²). Since task 09 `place_summaries` reads the designation, countries, realm, and site id from whichever details table a place has, so a recognition's profile has them too. `place_crops_percent` reads `place_stats_preferred` for `crops_percent` since task 07, so no sprout or method id is written in SQL. The old names were wrappers until the frontend moved in task 08, which dropped them (`20261119100000_drop_old_reads.sql`). Since Molding Places task 06 (`20261126100000_place_cleanup.sql`) the list reads take an array of place types, `p_place_types text[]`, and `place_matched` and `place_window` also return each place's type. Since Ecoregions task 05 (`20261128100000_ecoregion_filter.sql`) `place_matched`, `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, and `place_filter_stats` also take `p_ecoregion_ids uuid[]`. When it is set, they keep only the places with a confirmed, current `located_in` link to one of those ecoregions. The map reads `place_kept_ids` for those ids, because the tiles do not hold the links. Since Wayfinding task 05a (`20261202100000_photo_queue_and_licences.sql`) `place_matched`, `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, and `place_extent` also take `p_photo_suggestions boolean`. When it is true, they keep only the places with a `suggested` photograph. Row security shows those links to admins only, so for anyone else it keeps none. Since Management Units task 02 (`20261219100000_designation_country_filter.sql`) those reads and `place_filter_stats` also take `p_iso3 text[]` and `p_designations text[]`. A country matches any of a place's codes. A designation is matched without regard to capitals, narrows conservation areas only, and also finds the additional designations. `filter_designations(p_iso3)` returns the designations to choose from, with their counts. Since Stats Ledger task 10 (`20261224110000_intact_filter.sql`) `place_matched`, `place_window`, `place_window_count`, `place_rank`, `place_kept_ids`, and `place_extent` also take `p_intact_min` and `p_intact_max`, read from `place_intact_percent`. A range of 0 to 100 keeps every place, with a figure or not; a narrower one keeps only places with a figure inside it. `place_matched` and `place_window` return `intact_percent`, `place_window` and `place_rank` sort by `intact-desc` and `intact-asc` with places without a figure last, and `place_filter_stats` returns 40 `intact_bins` over 0–100%.

## 7. Naming

| Item | Rule | Example |
| --- | --- | --- |
| Table | plural, snake_case | `places`, `place_boundaries` |
| Association table | both names, plural last | `place_images` |
| Lookup table | plural, text id | `place_types.id = 'ramsar_site'` |
| Primary key | `id` | |
| Foreign key | singular table name + `_id` | `place_id`, `stat_run_id` |
| Timestamp | `_at`, timestamptz | `created_at`, `reviewed_at` |
| Date | `_on`, date | `released_on` |
| Status | text with CHECK, named for its question | `review_status`, `stats_eligibility` |
| Boolean | `is_` | `is_current` |
| Version | `-vN` in a text id, or `version_number` | `area-weighted-spheroid-v1` |
| Unique constraint | `<table>_<columns>_key` | `place_boundaries_place_id_version_number_key` |
| Check constraint | `<table>_<rule>_check` | |
| Index | `<table>_<columns>_idx` | `place_boundaries_geom_idx` |
| Function | verb or noun, snake_case | `approve_boundary`, `place_window` |

Words: **Places** for geographic things. **Stats** for calculated numbers. **Facts** is kept for future historical and descriptive information. **Cookbook** for processing recipes. Short forms: **crops** for cropland in new database ids, **old_growth**. Recipe and sprout ids keep their Cookbook names, such as `cropland-2024-v2`.

Text with CHECK is used instead of Postgres enums, because CHECK values can be changed in one migration.

## 8. Scale

At 50,000 places, about 10 stats, and 20 periods, `place_stats` holds about 10 million current rows. Ordinary B-tree indexes handle that. There is no partitioning, and no materialised view, until a real query is measured too slow. The import and the geometry copy use committed batches, never one long transaction.
