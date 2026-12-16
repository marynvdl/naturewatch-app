# Task 04 — Dam edits

Parcel: [Dam Years](../../parcels/dam-years.md).

Repositories: both. naturewatch-app adds the edits, their review and the live change on the map. naturewatch-analysis reads approved edits in the next build. Start after app #526 and analysis #64 are merged (both merged on 16 December 2026).

## Goal

In Edit mode, an admin sets a dam's year or barrier from its card, with the source. Once approved, the card and the timeline show the new value at once, for every visitor. The next records and tiles build keeps it. The values checked by hand in task 03b become the first approved edits.

## Facts already stored

- **The table.** `dams` has 254,850 hosted rows. Everyone reads it and only the owner writes. `dams/load.py` deletes and reloads every row, so `dam_edits` cannot have a foreign key to it, and an edit missing from a load would be lost.
- **Dams without a row.** The tiles hold 1,340,798 dams. One without a name, a year or Global Dam Watch data has no row and `named` false, and its card asks for none.
- **Year rule.** A year needs a `year_source`. `nature-watch-checked` is already in `sources`, and `year_url` holds the page.
- **Corrections.** `layer_corrections` is changed only through admin functions (`submit_correction`, `review_correction`, `admin_correction_list`), and only admins read it. `AdminCorrectionList.vue` is the queue, and `CorrectionForm.vue` uses `EditDialog`.
- **The card.** `FeatureCard.vue`, filled by `useFeatureCard.ts`. `dams.ts` keeps the rows read in the session.
- **The timeline.** `yearFilter` in `featureLayers.ts` compares the tile's `since` with the year. Since task 03b a year change only moves filters.
- **Position.** `dams` has no coordinates, so the queue cannot fly to a dam unless the edit stores a point.
- **Values checked by hand.** `cookbook/dam-values.csv` in naturewatch-analysis: 22 years and 1 barrier, already in the hosted table and in tiles v6. `dams/merge.py` puts them before every source.
- The hosted database has one admin.

## Decisions from the user, 16 December 2026

- An admin may approve their own edit. The form has **Save and approve** and **Submit for review**.
- The Corrections list gets a switch at the top, **Areas** or **Dams**. Each has its own count and paging.

## Do this

### naturewatch-app

1. **Migration: `dam_edits`.**
   - Columns: `dam_id`, `field` (`since` or `barrier`), `value`, `source_url`, `note`, the clicked point (`lon`, `lat`), `replaced`, and the review columns, RLS and audit trigger of `layer_corrections`.
   - `replaced` holds the dam's values from before the approval, so **Back to submitted** can restore them.
   - The database checks the value: a year from 1 to 2100, or one of the four barrier classes. A year needs a source link. A barrier needs a link or a note.
2. **Functions**, admin only: submit (with or without approval), review, and list.
   - Approving updates the `dams` row in the same transaction. A year clears `before_year` and sets `year_source` to `nature-watch-checked`. A dam without a row gets one.
   - Only one edit per dam and field is approved at a time. Approving a newer one moves the older to rejected, with the note "Replaced by a newer edit", and takes over its `replaced` values.
   - Setting an edit back restores the old values, or deletes a row that the edit created.
3. **Public read.** One function gives `dam_id`, `field` and `value` of approved edits, without notes or people.
4. **First edits.** A migration adds the 23 values checked by hand as approved edits, with their source, note, date and point. Their `replaced` values come from a merge without them (step 9).
5. **Edit on the card.** An **Edit** button on a dam's card, only for an admin in Edit mode. It opens an `EditDialog` with **Year built**, **River barrier** in the card's words, **Source link** and **Note**. It sends only what changed, one edit per field. Canals, weirs, pipelines and wastewater ponds have no dam id and no button.
6. **Review.** The **Areas** / **Dams** switch. A dam entry shows the dam's name, the old and new value, the source link, the note and the dates. Choosing it flies the map to the dam. The actions are the same as for areas: **Approve**, **Reject**, **Back to submitted** and a review note.
7. **Live change.**
   - When Dams is turned on, the app reads the approved edits once. `yearFilter` takes an edited dam's year from them, with a `match` on `dam_id`, and every other year from the tile.
   - The card reads the row of an edited dam even when its tile says it has none.
   - After a save or a review, the map and the session's rows are read again without a reload.
   - If the read fails, the map draws the tile years as it does now.
8. **Docs.** `docs/database/design.md` (table and access), `docs/blueprint.md` (how the map reads edits), `docs/user/using-the-map.md` (editing and review) and `docs/user/data.md` (a checked year). Correct the parcel where this file differs: the stored point, `replaced`, and an admin approving their own edit.

### naturewatch-analysis

9. **Merge.** `dams/batch.py merge` reads the approved edits from the database, read-only, and stores them beside the records without notes or people. `merge.py` puts them before every source, in place of the CSV. A dam with an edit always gets a row.
10. **Load.** `dams/load.py load` stops if an approved edit is missing from the file or differs from it, so an edit approved after the merge is not lost. The message says to run the merge again.
11. **Remove** `cookbook/dam-values.csv`, and update the recipe and `dams/README.md`.
12. **Check.** Run the merge on the laptop from the v2 blocks already there, without uploading. With the 23 edits it must give the same `dams.parquet` and `index.parquet` rows as v2.

### Tests and checks

13. pytest against the local database: access for visitors, users and admins; each value rule; approve, replace, set back and reject; a dam with and without a row; the public read shows no notes or people.
14. pytest in `dams/`: an edit beats every source, a dam without a row gets one, and the load stops on a missing edit.
15. vitest: the year filter with and without edits, the form, the queue switch, and the card of an edited dam without a row. Then the catalog suite, type-check and lint.
16. Browser check on the local stack, wide and narrow: edit a year to 2020 and approve it, then move the timeline from 2019 to 2020 and see the dam appear. Set it back and see the old year. Edit an unnamed dam. See that a visitor has no Edit button.

## Hosted step and cost

No Batch job, tiles build or hosted reload runs in this task. Tiles v6 already hold the 23 values, and the live change covers new edits until the next build.

The two migrations go to the hosted database after the local tests pass, after a dry run that lists only them, and before the app pull request merges. Afterwards, check that the hosted table has 23 approved edits and that the `dams` rows are unchanged.

## Do not

- Do not give visitors or signed-in users who are not admins any way to write, or to read notes or names.
- Do not add other fields, name search or AI suggestions. They are in the parcel's Deferred section.
- Do not let an edit remove a year ("Not dated"). Add it to Deferred.
- Do not change how area corrections work.
- Do not publish new tiles or records, or delete v5.

## Done when

- An admin can edit a year and a barrier from the card, and approve, reject or set back an edit.
- An approved year moves the dam on the timeline without a tiles build, for visitors too.
- The 23 values are approved edits in the hosted database, and the CSV is gone.
- The merge with the edits equals records v2, and a load cannot drop an approved edit.
- Tests pass in both repos, with one pull request in each, linking the other.

## How to work

Branch `feat/task-04-dam-edits` in both repos: from `develop` here, from `origin/main` in naturewatch-analysis. Approving this file approves the laptop merge and the hosted migrations as described above. Do this task only. Do not commit secrets, and do not add AI or tool attribution.
