# Task 04 — Corrections updates

Parcel: [Crop Years](../../parcels/crop-years.md).

Repositories: both. The update command and its routine are in naturewatch-analysis. naturewatch-app holds this file, the parcel and one blueprint fix. Task 03 has merged.

## Goal

`python tiles/global_cropland.py update` takes a new corrections snapshot and publishes the next version of every crop year. It rebuilds only the shards whose corrections changed. On a local window, an update gives exactly the tiles of a full rebuild with the same corrections. The routine is in `tiles/README.md`.

The first hosted update is deferred. On 18 December 2026 the approved crop corrections still matched the 16 December snapshot: 103 `remove`, and none submitted. The user chose to ship the command without a hosted run.

## Facts already stored

- **Kept state.** For each year from 2015 to 2024, `tiles.state_path` (`gs://nature-watch-bucket/tiles/cropland/<year>/v4/`) holds 302 shard records and 302 unquantised zoom 5 root tiles, about 40 MB of roots a year.
- **Shard digest.** `config_of` covers only the digests of the corrections that touch a shard (`corrections.touching`, 0.01° margin). It leaves out the recipe id. A shard whose kept record has the new digest does not change.
- **Merge.** `run_merge` makes zooms 0–4 from the roots (`pyramid.upper_levels`) and streams zooms 5–11 shard by shard (`pyramid.merge_entries`). `compare_versions.compare` checks a new archive against an old one: tiles that touch no correction are identical from zoom 5 up, and the tile ids are the same.
- **Archive metadata** names the recipe id, the version and the snapshot's SHA-256. So an archive of a year no correction changed still differs from the last version in its metadata.
- **Recipes.** `cookbook/recipes/cropland-<year>-v4.yaml`, ten files. A test checks that they differ only in the year and the seed path. They all name `corrections/cropland/2026-12-16/corrections.geojson`, SHA-256 `5c4da359…0673`.
- **Places.** The tiles are in `nature-watch-tiles`, `europe-west4`. The sprouts and the state are in `nature-watch-bucket`, the `EU` multi-region, read at $0.02 a GiB from a region and charged again for replication on write (`tiles/README.md`, billing check). Batch jobs run in `cropland.REGION`, `europe-west1` today.
- **The catalog** reads `cropland/{year}/v4/cropland.pmtiles`, one version for every year. `gs://nature-watch-tiles/cropland/2024/v3/cropland.pmtiles` was deleted on 18 December 2026. Soft delete keeps it until 25 December.

## Do this

### naturewatch-analysis

1. **`update`** in `tiles/global_cropland.py`:
   - Takes `--snapshot` (a local file written by `corrections.py snapshot`) and the current version, read from the ten recipes.
   - Compares the new snapshot with the current one by id, then lists the corrections that were added, withdrawn, or changed in shape or years. It stops with "nothing to update" when the SHA-256 is the same, or when no shard digest changes. An approved `add` stops it, as in the build.
   - For each year, it picks the shards whose digest under the new snapshot differs from the one under the current snapshot. It prints the shards and years, and the expected cost.
   - Writes the next version's recipes in place: `git mv cropland-<year>-vN.yaml` to `-vN+1.yaml`, with the new snapshot path and SHA-256, tiles path and state path. Nothing else changes.
   - Without `--approved` it stops there, and nothing billable runs. With `--approved` it uploads the snapshot, submits one shard job over the picked (year, shard) pairs, and then the merges.
2. **Update merge**, one per year, all ten years, so every archive names the new snapshot:
   - Zooms 5–11 of an unchanged shard are copied from the published archive. A rebuilt shard comes from its new shard file. The stream goes through `merge_entries`, so the order and count checks still apply.
   - Zooms 0–4 are remade from the kept roots, with the rebuilt shards' new roots.
   - `compare_versions` runs against the published archive, with the corrections of both snapshots. If it fails, nothing is published.
   - Publishes `cropland/<year>/vN+1/cropland.pmtiles` with the year-long cache header and a range check. It writes the new state at the new `state_path`: copies the unchanged records and roots on the server, and adds the rebuilt ones.
   - It never deletes the old version.
3. **Region.** Update jobs run in `europe-west4`, beside the tiles bucket, as a setting on the job. A full build keeps its present region. Scratch for an update is a prefix in `nature-watch-bucket`. An update's shards are small.
4. **Local proof**, on the Gonarezhou window from the sprout tile `20S_030E` of 2024, zooms 0–11, with `local`:
   - Build it with the 16 December snapshot. Then make a local test snapshot from it: add one polygon on cropland, withdraw one correction, change the shape of another, and narrow one correction's years so that it leaves 2024.
   - Run an update of the first build, and a full build with the test snapshot. Every tile id and every tile body must be the same, and so must the metadata. Only the touched shards are rebuilt.
   - The test snapshot is never uploaded or written to the database.
5. **Tests**, without network: the snapshot difference (added, withdrawn, shape, years), the shard choice per year, a correction whose years leave a year untouched there, the same SHA-256 stopping, `add` refused, the recipe writer changing only the version fields, and the update stream equal to a full merge on a synthetic window.
6. **Routine** in `tiles/README.md`, under Version 4: approve several corrections, then update once. Take a snapshot, run `update` and read its plan and cost, approve, submit, and record the job ids, status and cancel commands. Change the version in the app's catalog through an app pull request. After that deploys, ask before deleting the old version's archives and state. Give the expected cost of a typical update. Update the cropland rows in `docs/pipelines.md` only where they describe the build.

### naturewatch-app

7. **`docs/blueprint.md`**, bucket row: `cropland/2024/v3/cropland.pmtiles` was deleted on 18 December 2026, so remove it from the list.
8. **The parcel**: the task 04 line says what this task does. Under Deferred, add: the first hosted corrections update, which runs the routine when crop corrections are approved after 16 December 2026.

## Cost

The only download is one 2024 sprout tile, about 11 MB, to the laptop, which costs under $0.01. Approving this file approves it. Nothing else here is billable: no Batch job, upload or Earth Engine run.

## Do not

- Do not submit a Batch job, upload a snapshot or publish a version. The first hosted update is deferred.
- Do not change `layers.json` or `docs/user/`. The catalog stays on v4.
- Do not write to `layer_corrections`, or change the sprouts, the v4 archives or their state.
- Do not build `add`, start an update automatically, or make updates for other layers.
- Do not add a GitHub workflow.

## Done when

- `update` plans an update from a snapshot, writes the next recipes, and submits only with `--approved`.
- On the Gonarezhou window, an update and a full rebuild with the test snapshot give the same tiles and metadata. The numbers are in `tiles/README.md`.
- The tests pass in `tiles/` and `cookbook/`, and the routine is in `tiles/README.md`.
- The blueprint no longer lists v3, and the parcel's Deferred section holds the first hosted update.

## How to work

Follow `CLAUDE.md` in each repo. In naturewatch-analysis, branch `feat/task-04-crop-corrections-updates` from `main`, one pull request into `main`. Here, branch `data/task-04-crop-corrections-updates` from `develop`, one pull request into `develop`. Each links the other. Run the pytest folders separately (`tiles/`, then `cookbook/`).
