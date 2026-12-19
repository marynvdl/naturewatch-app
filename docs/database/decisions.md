# Database decisions

Why the database is designed as it is. The design itself is [design.md](design.md). Each record states the decision, the reason, the alternatives considered, and what the choice costs. A superseded record is marked and kept.

*Status of records 1 to 18: proposed, 9 November 2026, in the [Database Honing](../archive/parcels/database-honing.md) parcel.*

## 1. One `places` table for every kind of Place

**Decision.** Countries, conservation areas, recognitions, ecoregions, and old-growth ecosystems are all rows in `places`.

**Why.** The Stats Pipeline, the Tiles Pipeline, search, relationships, images, and boundaries all treat a Place the same way, whatever its type. One table gives one id space, one foreign key target, and one boundary model. PMTiles features from any archive resolve to the same table.

**Alternatives.** A table per kind (`countries`, `protected_areas`, …). Each kind would need its own boundaries, stats, images, and relationship tables, or a polymorphic reference that loses foreign keys.

**Cost.** Attributes that only some kinds have go into details tables (record 3). A query that wants one kind filters by type.

## 2. Types and categories as two small lookup tables

**Decision.** `place_categories` and `place_types`. A Place points to a type. A type points to a category. Text ids.

**Why.** The hierarchy has two levels. A recursive parent-child table would allow any depth, which nothing needs, and makes every query walk a tree. Administrative nesting, such as a province in a country, is a relationship between Places, not a type hierarchy.

**Changing it later is cheap.** Places only reference a type. Moving `old_growth` under `ecology` changes a few `place_types` rows. Foreign keys to the text ids use `on update cascade`, so an id can be renamed in one statement. Code and policies must not depend on category ids.

**Alternatives.** A Postgres enum, as today. Values cannot easily be removed or renamed, and an enum cannot carry `details_kind`. A self-referencing `place_types` tree has the depth problem above.

## 3. Type-specific attributes in details tables

**Decision.** One table per kind that needs its own attributes: `conservation_area_details`, `recognition_details`, `old_growth_details`. Each has `place_id` as its primary key. Searchable and validated fields are columns. The raw source row is kept in `source_attributes jsonb`.

**Why.** IUCN category, designation, and protection kind are filtered, checked, and shown. They need columns, CHECK constraints, and indexes. Raw extras need none of that.

**Alternatives.**
- Nullable columns on `places`. `places` would grow a column for every kind, most of them null.
- JSONB only. Nothing would be validated, and queries on a key are hard to index.

**Cost.** A join per kind. A trigger checks that the details table matches the place's type.

## 4. Stable identity across source releases

**Decision.** A Place's ids in other datasets are stored in `place_source_ids`, keyed on the source, not the release. An import matches each record to a Place through confirmed rows. It writes a reconciliation report before changing anything. A record that does not match clearly becomes a `proposed` mapping, and a person decides.

**Why.** Today `places` is unique on the release and the WDPCA id. The next release would give every place a new id. Source ids also change between releases: a site can be split into parcels, parcels can be joined, and records disappear. None of these may be resolved silently.

| What the import finds | What it does |
| --- | --- |
| The same SITE_PID, similar shape | Updates through a new boundary version |
| The same SITE_PID, a very different shape | Adds the boundary as `proposed` and flags the place |
| A new SITE_PID inside a known SITE_ID | Creates a `draft` place, and marks the site's `wdpa_site_id` as `proposed` for review |
| A known SITE_PID gone, with its area now under other SITE_PIDs (a split or a join) | Proposes mappings to each. Review chooses a merge or a new place. |
| A new SITE_PID with no candidate | Creates a `draft` place |
| A known SITE_PID that is missing | Keeps `last_seen_release_id`, flags the place. Never withdraws it automatically. |

**Site or parcel.** A Place is one WDPCA parcel, keyed on `SITE_PID`. Record 20 has the decision. Both every `SITE_PID` and each `SITE_ID` are stored. When a person has merged parcels, their SITE_PIDs all point at the kept place.

**Alternatives.** Match on name or geometry alone. That is not reliable enough to run without a person.

## 5. Boundaries are versions in their own table

**Decision.** `place_boundaries` holds every boundary version. One boundary per place at most has `is_current = true`. This is enforced by a partial unique index and a CHECK that a current boundary is approved. Changing the current boundary is one RPC in one transaction.

**Why.** It gives a stable Place, a full history, a source on every version, review before use, and Stats that name the exact version they used.

**Alternatives.**
- **`places.current_boundary_id`.** This needs a foreign key from `places` to boundaries and one back, so inserts need a deferred constraint. It also cannot check that the boundary belongs to the same place without a composite key.
- **History by date range** (`valid_from`, `valid_to` with an exclusion constraint). This suits "what was true on date X". But approval order matters more here than dates, and the range adds complexity.

**Cost.** Every read of a place's shape joins to the current boundary.

## 6. Only accepted boundaries must be valid

**Decision.** `place_boundaries` accepts any non-empty polygonal geometry. A CHECK requires `st_isvalid` only when `review_status = 'approved'`. A repaired geometry is a new version that points back with `derived_from_boundary_id`.

**Why.** An invalid submission must be stored so its problem can be recorded and shown. A boundary the app relies on must never be invalid. Repairing in place would lose the original.

**Alternative.** A CHECK on every row. Invalid submissions would be refused before anyone could review them.

## 7. Boundary quality as findings, with thresholds in code

**Decision.** `boundary_checks` stores one row per check per boundary: the check, its category, the outcome, the measured value, the threshold used, and the checker version. There are three categories: technical, modelling, and processing cost. There are four checks to start: `geometry_valid`, `small_components`, `holes`, and `vertex_count`. Thresholds are set per place type in the QC code, not in the database.

**Why.**
- Findings need history and need to say who or what found them. A column per check on the boundary cannot hold that.
- A multipart boundary is not wrong in itself. Many real protected areas have many parts. So modelling checks warn, they do not fail.
- Processing cost is not a question of trust. It affects Stats eligibility only, never `qc_status`.
- One threshold cannot fit a country and a small reserve.
- Keeping thresholds in versioned code, and recording the threshold used, avoids a configuration table and keeps old findings explainable.

**Alternatives.** A `boundary_check_types` table holding thresholds. It is not needed while one QC program owns the checks.

## 8. Stats eligibility is stored and changed only on purpose

**Decision.** `stats_eligibility` on the boundary: `pending`, `eligible`, or `excluded`, with who set it, when, and why. It is changed only through an RPC. A CHECK allows `eligible` only when `qc_status` is `passed` or `accepted`. Every new boundary starts `pending`. The Stats Pipeline reads only `stats_eligible_boundaries`: the current, eligible boundaries of published places.

**Why.**
- Eligibility cannot be fully derived, because a person may accept a warning or exclude an expensive boundary.
- Storing it with a constraint keeps it consistent with QC.
- Starting at `pending` means approving a new boundary never quietly puts it back into Stats.

**Eligibility is not selection.** Eligibility says a boundary may be processed. A run's selection says which eligible boundaries that run did process. `stat_runs.selection` records the criteria. `stat_run_issues` records boundaries that failed or were skipped.

**Since Shaping Boundaries task 03b**, `review_boundary` changes eligibility on purpose too, as an admin's verdict. Eligibility no longer implies being under the vertex cap: a correct heavy boundary is made eligible, and a run applies the cap from the latest `vertex_count` finding and records it in its `selection`.

## 9. One source model with explicit foreign keys

**Decision.**
- `sources` holds anything a record can come from: datasets, publications, platforms such as Wikimedia Commons, and Sooty Earth contributors.
- `source_releases`, the renamed `sources` table, holds versions for the sources that publish them.
- `licences` is separate.
- Every table that needs provenance carries the same columns: `source_id`, `source_release_id`, `source_record_id`, `source_url`.

**Why.**
- One place to describe a source, reused everywhere.
- Real foreign keys from each record, with a composite key so a release always belongs to its source.
- A paper or a Commons image does not have to pretend to be a dataset release.
- Citations sit on the release where they name a version, as WDPCA's do, and on the source otherwise.

**Alternatives.**
- Separate `publishers`, `datasets`, `publications`, and `source_records` tables. These are more correct on paper, but have more joins and nothing that needs them.
- A generic `record_sources (record_type, record_id, source_id)` table. It loses foreign keys.

**Cost.** Some `sources` columns only apply to some kinds, such as `doi` for publications.

## 10. Stats are append-only rows, and the app chooses through a selection

**Decision.**
- `place_stats` holds one row per value: run, place, boundary version, stat, sprout, method, and period. Rows are never updated.
- `stat_selections` names the sprout and method the app shows for each stat and period.
- The view `place_stats_preferred` shows, for the current boundary, the latest value from a successful run of the selected sprout and method.

**Why.**
- **One row per value, not area and percent side by side.** Fire counts and tree height means do not fit `area_km2` and `percent` columns. Area and percent from one calculation stay consistent because they share a run and a boundary. `stats.denominator_stat_id` records what a percentage is a percentage of.
- **No `is_current` on rows.** It would have to be maintained on every rerun and boundary change, and partial reruns make that error-prone. Deriving the preferred value is simpler, and it cannot drift.
- **An explicit selection.** A new sprout or method appears only when chosen, in one row. Each place does not fall back to an older version, because a list that mixes versions misleads.
- **History.** A boundary change, a new sprout, or a new method adds rows. Nothing is lost. A wrong run is marked `retracted`, not deleted. Only problems, not every intermediate result, go into `stat_run_issues`.

**Cost.** The preferred view does a `distinct on`. If the list query becomes slow, the view can be materialised then.

## 11. Relationships are semantic. Spatial overlap is computed, and nothing adds up.

**Decision.**
- `place_relationships` holds typed links (`part_of`, `located_in`, `recognises`, `overlaps`) with origin, review status, and provenance.
- Symmetric types are stored once.
- Spatial overlap is computed on demand by an admin function and not stored. Only a reviewer's decision is stored.
- A candidate link may be stored as `proposed`, computed on a laptop from the boundaries, for a reviewer to decide: the `recognises` links, and since Shaping Boundaries task 04 the `overlaps` links between conservation areas. The database still does not compute all pairs.
- Derived rows may carry `subject_coverage` and the boundary versions they were measured on.

**Why.**
- A park in two countries, a World Heritage Site covering three parks, and a Ramsar site covering part of a park are all real. The profile needs to show them.
- Storing every intersection between 50,000 places would be large and mostly unused.
- **No relationship type means Stats can be added up.** Places can overlap and leave gaps. Totals need their own calculation on a union.

**Why `recognises` and not `part_of`.** `part_of` claims containment. A World Heritage Site is a statement about a park, and its boundary often does not contain the park or sit inside it.

## 12. Recognitions are Places of their own

**Decision.** World Heritage Sites, Ramsar sites, and later other designations are Places in category `recognition`. Each has its own boundary and source. They are linked to conservation areas with `recognises`, after review.

**Why.**
- Each recognition keeps its identity and boundary, and can be browsed and searched.
- Parks show their recognitions on their profile.
- Nothing is hidden or deleted.
- What the map shows by default is a frontend and catalogue decision. A separate PMTiles archive for recognitions, styled differently, needs no schema change.
- If a reviewer decides two records are the same thing, the Place is merged through `merged_into_place_id`, and the old id still resolves.

**Alternatives.**
- A flag on the protected area. This loses the recognition's own boundary and identity.
- Hiding recognitions as duplicates. Many are not duplicates.

## 13. Conservation area, not protected area

**Decision.** The category is `conservation_area`. It covers WDPCA protected areas and OECMs. Formal protection is recorded in `conservation_area_details`: `protection_kind`, `designation`, `designation_type`, `legal_status`, and IUCN category.

**Why.** WDPCA joins two databases: protected areas and other effective conservation measures. Calling every record a protected area is wrong for OECMs. Protection is an attribute, not a type.

## 14. Shared images, linked per entity

**Decision.** `images` holds the file, its rights, its source, and who uploaded it. `place_images` links an image to a Place, with its own review status, caption, order, and primary flag. Species get `species_images` in the same shape.

**Why.**
- One photo can serve Odzala-Kokoua National Park and the Odzala World Heritage Site. Its licence is stored once, and each link is reviewed on its own.
- Suggestions and approved images share one table with a status, because a suggestion is about an image for a place.
- User uploads only need `uploaded_by` and a Storage path. The uploader and the rights holder are kept apart.

**Alternatives.**
- `images.entity_type` with `entity_id`. This loses foreign keys.
- Separate candidate and approved tables. Approving would mean moving rows.

## 15. Supabase Auth, profiles, and roles

**Decision.** Sign-in is Supabase Auth only. The database adds `profiles` (one per `auth.users` row) and `user_roles` (`contributor`, `editor`, `admin`). There are no custom auth or external-identity tables.

**Why.** `auth.identities` already maps sign-in providers to a user. A new provider adds no tables.

**iNaturalist (deferred).** iNaturalist is an OAuth2 provider and supports PKCE. Supabase supports custom OAuth2 and OIDC providers. A spike must confirm that iNaturalist has a user-info endpoint that accepts the OAuth token. If it does not, a small server function would be needed.

## 16. Each workflow owns its review, plus one audit log

**Decision.** Boundaries, image links, source matches, relationships, and draft places each carry their own review columns. There is no generic change-request engine. `audit_log` records changes to admin-edited tables, by trigger, without geometry.

**Why.** Each workflow has a different payload and different rules. A generic engine would store payloads as JSON, lose foreign keys, and need its own apply step. Metadata edits are the one case without a natural home. They get `place_edit_requests` when that workflow is built.

## 17. Migrate by copying geometry out, not by renaming

**Decision.** Keep `places` as the Place table, with the same ids, foreign keys, policies, and PMTiles ids. Copy geometry into a new `place_boundaries` with new ids, in batches. Drop `places.geom` only after every reader has moved.

**Why.** Renaming `places` to `place_boundaries` would save about 3.5 GB of temporary disk. Growing the disk for the copy is agreed. But a rename means:
- views follow the renamed table while functions follow the name, so the read path splits without an error;
- the public policy and grants follow to the boundaries;
- `facts` would point at boundaries;
- boundary ids would equal place ids, which hides bugs.

The dependency table is in the [parcel](../archive/parcels/database-honing.md#dependency-analysis).

**Cost.** A temporarily larger disk, and a longer backfill on Large compute.

## 18. Text with CHECK instead of enums

**Decision.** Status fields are `text` with a CHECK constraint. Lists that grow, such as types, stats, and licences, are lookup tables.

**Why.** A CHECK can be changed in one migration. An enum value cannot easily be removed or renamed, as the current `place_type` shows.

## 19. A conservation area Place is the whole WDPCA site

**Superseded by [record 20](#20-a-conservation-area-place-is-one-wdpca-parcel) on 11 November 2026.** Task 05 carried it out, and task 05a undid it.

*Decided 10 November 2026 by the user, in task 01 of the [Database Honing](../archive/parcels/database-honing.md) parcel. It settles the open question in record 4.*

**Decision.** One Place per WDPCA `SITE_ID`. Its parcels, one per `SITE_PID`, together form the Place's boundary. `place_source_ids` holds one `wdpa_site_id` row per Place and one `wdpa_site_pid` row per parcel, all pointing at that Place. The 10 km² rule applies to the site's total area.

**Why.**
- WDPCA defines `SITE_ID` as the protected area or OECM as a whole, stable for that site. `SITE_PID` names one parcel, and parcels are split, joined, and renumbered between releases. Keying on the stable id leaves fewer changes for a person to review.
- A park split into parts is one park to a reader. Today the Mongolian parks split into /A/ and /B/, the Iberá nuclei, and the core and buffer zones of a biosphere reserve show as several Places, mostly with the same name.
- The change is small. On 10 November 2026, 74 of 50,889 sites had more than one stored parcel, holding 186 of 51,001 places. None is in South Africa, and none has a fact.

**Alternatives.**
- A Place per parcel, as today. Nothing would be merged, and each parcel would keep its own designation. A site would still show as several Places, and every split or join in WDPCA would need a review per parcel.
- A Place per site that also keeps each parcel as its own linked record, so a parcel's designation and area survive. That is more tables and more review for 0.4% of places.

**Cost.**
- 186 places become 74. The 112 others are set to `merged`, with `merged_into_place_id` pointing at the kept place, so their ids still resolve. The kept place is the one with the largest parcel.
- One designation per Place. 7 of the 74 sites mix designations across parcels. Gorongosa (`SITE_ID` 801) has a National Park parcel and a Buffer Zone parcel. The per-parcel values stay in `source_attributes`, and those Places are flagged for review.
- Parcels under 10 km² were never imported, so a merged boundary leaves them out until the next import brings in every parcel of each site. A site whose parcels are each under 10 km², but which totals at least 10 km², is missing until then too.
- Stats are calculated per site. A parcel-level figure needs its own calculation.

## 20. A conservation area Place is one WDPCA parcel

*Decided 11 November 2026 by the user, in task 05a of the [Database Honing](../archive/parcels/database-honing.md) parcel. It supersedes record 19.*

**Decision.** One Place per WDPCA `SITE_PID`. Parcels of one `SITE_ID` become one Place only when a person decides so. The decision is recorded in the site row's `match_status` (task 06). Until then the site's `wdpa_site_id` row is `proposed`, on its largest parcel. A merge keeps one place, sets the others to `merged` with `merged_into_place_id`, and points their SITE_PIDs at the kept place. The 10 km² rule applies per parcel, as at import.

**Why.**
- Merging by rule lost places worth watching on their own. Gorongosa National Park became part of its buffer zone, and the IUCN Ia cores of seven Mexican category VI sites became part of their sites.
- A fixed rule, such as one place per designation, still decides without a person, and zoned sites with one designation stay merged.
- Every parcel keeps its own designation, IUCN category, area, and boundary.
- A merge is a person's decision that can be undone, as record 4 asks of every unclear match.

**How a site is decided.** The user's criteria from the review of 11 November 2026, applied in this order:

1. The parcels have different IUCN categories: keep apart. This holds when the review first said merge: Whitemud Watershed (III and IV), Economy River (Ib and Not Reported), and Whiteshell (II and III) stayed apart.
2. The parcels have different designations: keep apart.
3. The parcels are zones of one reserve, such as a core, buffer, or transition zone: keep apart, because each zone has its own conservation goals. Gadabédji keeps its three zones apart although they share a name, a designation, and a category.
4. The parcels have the same name apart from a part suffix (` /A/`, ` /B/`, `-1`), the same designation, and the same IUCN category: merge. The merged place drops the suffix.
5. The parcels are one management unit with one designation, under different names: merge, and name the unit (Iberá National Park, Iberá National Reserve).

The 74 decisions, each with its reason, are the worked examples in `supabase/migrations/20261117110000_wdpa_site_decisions.sql`: 35 merges and 39 keep-aparts. A site can be decided again later. 555599263 keeps an IUCN Ia core apart, and its two category VI parcels could still be merged with each other.

**Alternatives.**
- One Place per site (record 19). It merges by rule and loses parcels worth monitoring.
- One Place per site and designation. It still merges by rule, and invents an identity that matches no WDPCA id.

**Cost.**
- `SITE_PID` changes more often between releases than `SITE_ID`. Splits, joins, and renumbering go to review. On 11 November 2026 that concerns 74 of 50,889 sites.
- Until reviewed, a site with several parcels shows as several places, such as the Mongolian /A/ and /B/ parts.
- A site-level figure needs its own calculation on the union. Record 11 already says Stats do not add up.
- `place_boundaries.source_record_id` holds SITE_PID. Task 05's version 1 rows hold SITE_ID, which differs for 190 single-parcel sites and for the 74 superseded site unions.

## 21. Which WDPCA designations are recognitions

*Decided 12 November 2026 by the user, in task 09 of the [Database Honing](../archive/parcels/database-honing.md) parcel, from a review page of all 980 stored designations with their WDPCA `DESIG_TYPE` and how much they overlap other designations.*

**Decision.** 32 designations are recognitions, in six place types. Every other designation is a conservation area. Grouping is by the stored designation text, WDPCA `DESIG_ENG`.

| Type | Designations |
| --- | --- |
| `world_heritage_site` | World Heritage Site (natural or mixed) |
| `ramsar_site` | Wetland of International Importance (Ramsar Site), and the national-coded RAMSAR Sites, RAMSAR Wetland, RAMSAR |
| `biosphere_reserve` | UNESCO-MAB Biosphere Reserve |
| `natura_2000_site` | Special Areas of Conservation (Habitats Directive), Special Protection Area (Birds Directive), Site of Community Importance (Habitats Directive), and the national-coded Natura 2000 SCI, Natura 2000 SPA, Natura 2000, ZPS - Natura 2000, ZSC - Natura 2000 |
| `emerald_site` | Emerald Network, Emerald Sites |
| `other_recognition` | ASEAN Heritage Park, Specially Protected Area (Cartagena Convention), Marine Protected Area (OSPAR), and the nationally designated biosphere reserves and their zones |

On 12 November 2026 that was 11,480 of 50,937 published places: 207, 1,087, 220, 8,770, 1,029, and 167. `recognition_type_for_designation()` in `20261120110000_recognition_places.sql` is the list.

**Why.**
- These designations are statements about land that other designations already protect, or protect in part. Natura 2000 parcels mostly lie on each other: the median Special Protection Area lies 84% inside a Special Area of Conservation. About half of World Heritage and Ramsar sites lie at least half inside one park.
- In the conservation area list they counted the same ground twice and pushed parks out of the largest-first list.
- `DESIG_TYPE` alone does not separate them. Some countries code a Natura 2000 or Ramsar listing as National, and a nationally designated biosphere reserve is National too.
- The nationally designated biosphere reserves stay apart from UNESCO-MAB, because not every one is a UNESCO listing.

**Alternatives.**
- By `DESIG_TYPE`, international and regional only. It misses the national-coded copies of the same schemes.
- Only World Heritage and Ramsar. It leaves Natura 2000, the largest overlap, in the list.
- None yet, with `DESIG_TYPE` as a tag. The parks list keeps the double counting.

**Cost.**
- A designation text that a later release adds or spells differently stays a conservation area until the list is extended.
- The Protected areas list no longer shows recognitions. They come back as their own layer and Places buttons in task 09b.

## 22. Curated values are overrides, not edits to source columns

*Decided 13 November 2026 by the user, when defining [Molding Places](../archive/parcels/molding-places.md).*

**Decision.** A curated display name, tagline, description, designation, or country list is stored in `place_curations`, one row per place. `places.name` and the details tables keep what the source says. The public reads show the curated value when it is set, and the source value otherwise.

**Why.**
- The source data and its attribution stay as imported.
- A new WDPCA release can update the source columns without overwriting a person's edit, so the importer needs no rule about which fields to skip.
- Clearing a curated value goes back to the source value.
- `audit_log` records each change with who made it.

**Alternatives.** Writing edits into the source columns, with `audit_log` keeping the old values. The reads are simpler, but every import would have to know which fields a person changed.

**Cost.** The reads join one more table. A curated value can go stale when the source changes, and nothing flags that yet.

## 23. Suggestions are rows a person approves

*Decided 13 November 2026 by the user, when defining [Molding Places](../archive/parcels/molding-places.md).*

**Decision.** Pipelines suggest photographs and taglines. They never publish them.
- A suggested photograph is an `images` row with a `place_images` link in status `suggested`. Photographs come only from Wikimedia Commons, and only under a licence in `licences`.
- A suggested tagline is a `place_tagline_suggestions` row. It is drafted by Claude only from the place's Wikipedia text. It stores that page's URL and the sentence that supports it. A place without a Wikipedia article gets no suggestion.
- An admin approves, edits, or rejects each suggestion.
- The first runs cover the published World Heritage Sites only.

**Why.**
- A tagline makes claims such as "largest" or "first", and an ungrounded model invents them.
- The supporting sentence lets a reviewer check a claim in seconds.
- Keeping suggestions in the same tables as approved items, with a status, means approving one does not move rows (record 14).
- A small first batch tests the quality and the cost before larger runs.

**Alternatives.**
- Drafting taglines from the name and designation alone. This covers more places, but makes invented superlatives likely.
- Using the Wikipedia short description verbatim. It is free, but rarely memorable.
- A generic suggestions table for every field. Each workflow keeps its own review instead (record 16).

## 24. Withdrawing and flagging places by hand

*Decided 16 November 2026 by the user, for [Molding Places task 06](../archive/tasks/task-06-place-cleanup.md).*

**Decision.**
- An admin withdraws a place by setting `publication_status` to `withdrawn` with a reason and an optional note. Restoring sets it back to `published`.
- A reason is short free text. The field suggests the reasons already in use, most used first, then a few presets such as "Already captured by other places". Typing a new one adds it.
- The map hides withdrawn places at once by reading their ids with `withdrawn_place_ids()`. The PMTiles still hold them until the next rebuild.
- A withdrawn place gets no new facts, because the Stats Pipeline reads only published places. There is no separate switch.
- An admin flags a place as needing attention with a reason, chosen or typed the same way, and a note. The flag is a stored row in `place_attention`, not a derived finding.

**Why.**
- Places that duplicate others, such as a park already captured by its parts, should leave the map without deleting anything.
- Rebuilding the tiles for each withdrawal costs a Batch run. The list of withdrawn ids is short, so the map can filter it.
- A person often sees a problem that no check finds, and the reasons cannot all be known in advance. Suggesting the reasons in use keeps the wording consistent, so the lists can be grouped by reason later.

**Alternatives.**
- Rebuilding the PMTiles after each withdrawal. Correct without a client filter, but slow and billable for each change.
- A separate "calculate facts" switch per place. Stats eligibility per boundary is planned in [Shaping Boundaries](../archive/parcels/shaping-boundaries.md) instead.
- A fixed list of reasons, enforced by a CHECK. Consistent, but every new reason would need a migration. Agreed first, then changed by the user on 16 November 2026 during evaluation.
- Deriving "needs attention" only from checks, as design.md §3 first said. That still comes, beside the manual flag.

**Cost.** Until a rebuild, every visitor reads the withdrawn ids once per page load. The withdrawn places stay in the archives, so anyone reading the tiles directly still sees them.

## 25. Management units and additional designations

*Decided 17 December 2026 by the user, when defining [Management Units](../archive/parcels/management-units.md). Built in its task 01.*

**Decision.** Every conservation area is a Place with its own boundary and designation. `places.area_role` says how it counts on the map:
- `management_unit`, the default: the area shows on the map and in the list.
- `additional_designation`: another legal status on ground that already has a unit. It leaves the default map and list, and shows on the unit's profile.

Other place types have no role. The unit an additional designation sits on is read from the confirmed `overlaps` links (record 11). There is no new relationship type.

| Area | Designation | Role |
| --- | --- | --- |
| Kruger | National Park | management unit |
| Dartmoor | National Park | management unit |
| North Dartmoor, inside Dartmoor | Site of Special Scientific Interest | additional designation |
| A Site of Special Scientific Interest on its own | Site of Special Scientific Interest | management unit |
| Muhuwesi Forest Reserve and Muhuwesi GCA, one boundary | one each | one is the unit, an admin chooses which |

- An additional designation stays published. It keeps its profile and boundary, search and the designation filter find it, and it gets Stats.
- It needs a confirmed `overlaps` link to at least one management unit. The last such unit cannot be hidden or given the other role first.
- The role is per place, not per designation. It is on `places`, because it is a person's decision and the details tables keep what the source says (record 22).

**Why.**
- Overlapping parks count the same ground twice for a reader, but different laws apply to each designation, so none can be dropped.
- Whether an area shows is one fact about that area. An Eco Sensitive Area over hundreds of forests leaves the map with one change.

**Alternatives.**
- A link type, "additional designation of", with no tag. Whether an area shows would depend on which links exist, and one large area would need hundreds of them.
- A place type for designations, as for recognitions (record 21). The same designation can be a unit in one place and not in another.
- Cutting the inner areas out of the outer one. The boundary and area would no longer match the official ones.
- The names "core" or "primary" unit. A core is a zone of a reserve, and the Pressure and Cores parcel uses the word. Primary reads as a ranking.

**Cost.** Every read that lists areas has to apply the role. Some overlap stays where two areas are both real units.

## 26. Boundary sources: WDPCA and contributions

*Decided 18 December 2026 by the user, in [Management Units task 03](../archive/tasks/task-03-out-of-date-records-evidence.md). Built in that parcel's task 05.*

**Decision.** WDPCA stays the base for conservation area boundaries. An out-of-date WDPCA boundary is improved from a government source, another published source, or an upload, never from OpenStreetMap.
- A source is used only if its licence allows publishing and redistribution, and that licence is recorded in `sources`.
- Each contributed boundary records how it was made: drawn from scratch, taken from an official source, or edited from a WDPCA boundary. An edit of WDPCA stays under WDPCA's terms. The terms for contributions allow them to move under ODbL.
- Stale WDPCA records are found from WDPCA itself: a newer area inside an older one, a mapped area far from the reported one, or a status of Proposed. OpenStreetMap is not used to choose, draw, or check a record to fix. It is only counted, by country and designation.
- Boundaries from several sources can sit side by side for one place. One is preferred, and the map and Stats read it. This widens [record 5](#5-boundaries-are-versions-in-their-own-table), where a new version replaces the last. A published output names the sources it holds.

**How it is built** (task 05). `is_current` still marks the preferred boundary, so the reads, the tiles and Stats did not change. A redraw is a new approved version, and the WDPCA version it replaces stays stored as superseded. `submit_boundary` records each version's source: a source other than the contributors and WDPCA needs a licence, and a WDPCA cut names the WDPCA boundary it was cut from and takes its release. A current boundary per source waits for the first import of a new WDPCA release, which will need to update the WDPCA version without replacing a preferred redraw.

**The fallback.** The user asked UNEP-WCMC on 18 December 2026 whether the WDPCA can be served as vector tiles from a public bucket, and whether a corrected boundary from an official source may be shown. No answer had arrived when this record was written. If UNEP-WCMC refuses, Nature Watch moves to OpenStreetMap plus contributions, which is why contributions stay portable.

**Why.**
- The [WDPCA terms](https://www.protectedplanet.net/en/legal) allow non-commercial publishing with attribution. They forbid sub-licensing and redistribution without UNEP-WCMC's written permission.
- Under the OSMF guidelines, ODbL share-alike applies to other data when it is mixed with OpenStreetMap data for one feature type, even in separate layers ([Horizontal Map Layers](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Horizontal_Map_Layers_-_Guideline)). It applies when the two datasets reference each other ([Collective Database](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline)). It also applies when data is added "based on comparison with OpenStreetMap". A layer of WDPCA and OpenStreetMap shapes would have to be released under ODbL, which the WDPCA terms do not allow.
- WDPCA plus contributions keeps one set of terms, and the single layer of current, non-overlapping management units stays possible.

**Alternatives.**
- One master boundary merged from WDPCA and OpenStreetMap. Share-alike would reach the WDPCA shapes.
- OpenStreetMap for whole countries and WDPCA elsewhere ([Regional Cuts](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Regional_Cuts_-_Guideline)). Allowed only for a country or more, all from one source, with no cut chosen for being good. The designations and statuses would then differ by country.
- OpenStreetMap only. One open licence. It misses many designations, such as the SSSIs around Dartmoor, and tags status and year unevenly. This is the fallback.

**Cost.**
- Fixes are slower. An official source has to be found for each boundary, and many have none, or no clear licence.
- The ODbL counts show what OpenStreetMap has, but cannot be used to fix a record.
- Each contribution needs its origin recorded, and the contributor terms written.
