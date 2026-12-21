# Task 06 — Corrections

Parcel: [Backlog Bits](../../parcels/backlog-bits.md).

Repository: naturewatch-app. Branch `feat/task-06-corrections` from `develop`, and open one pull request into `develop`. Task 05 merged in #552.

## Goal

- A click inside a correction's outline on the map opens that correction in the Corrections list.
- In Edit mode, the chosen correction's shape can be edited with the shared draw tool.
- Mines does not ask for the kind on Remove here.
- A Remove correction can say what the ground is instead, chosen from a list or typed.

## Facts already stored

From the code, on 21 December 2026:

- **`layer_corrections`** is in `supabase/migrations/20261204100000_corrections.sql`, and its design in [design.md §4.7](../../database/design.md#47-corrections). Admins write it through `submit_correction()`, `review_correction()` and `set_correction_photos()`. `admin_correction_list()` (`20261205100000_correction_queue.sql`) reads it with the polygon as GeoJSON. No RPC changes a correction's shape.
- **The outlines.** `src/corrections/outlines.ts` draws the submitted (dashed) and approved (solid) corrections in blue, and the chosen one thicker, only while an admin in Edit mode has the Corrections list open on Areas. They are line layers, so a click inside one does nothing. Choosing an entry in `src/components/AdminCorrectionList.vue` sets `CorrectionsStore.chosen`, and the map flies to it. The list shows one status at a time: Submitted, Approved or Rejected.
- **The shared draw tool** is `mapDraw()` in `src/places/mapDraw.ts`. Measuring, drawing a correction and editing a boundary share it. `src/places/boundaryEdit.ts` edits a boundary in it: it loads the shape marked `BOUNDARY_EDIT`, keeps it in point editing, puts back a shape the tool drops, and writes each change to the store.
- **The form** is `src/components/CorrectionForm.vue`, built from each layer's `corrections` block in `layers.json` (`src/corrections/form.ts`). Mines lists its `kind` value with `"actions": ["remove", "add"]`, so the form asks for the kind on Remove here.
- **The tiles** apply approved corrections from a frozen snapshot, in naturewatch-analysis. A shape or status change reaches the map at the layer's next tile update.

## Decided

The user chose these on 21 December 2026:

- **A click inside an outline** opens its correction while the Corrections list is open on Areas, as choosing its entry does. Visitors never see corrections.
- **Saving a new shape** sets an approved or rejected correction back to submitted, so it is reviewed again.
- **What the ground is instead** is offered on Remove here for every layer, and can be left empty. The list starts with overgrazing, heavy grazing, erosion, cleared land, cropland, natural vegetation, hillside and rocks. An admin can also type a new value, and a stored value is offered from then on.

## Do this

1. **Migration** `supabase/migrations/<timestamp>_correction_shape_and_ground.sql`:
   - Add `layer_corrections.ground_instead text`, null, trimmed, 1–60 characters, only on `remove` (a check).
   - `submit_correction()` takes `p_ground_instead text default null`. Replace the function, and keep the grants.
   - `admin_correction_list()` also returns `ground_instead`.
   - New `correction_ground_values()`, admin only: the starting list, then the distinct stored values not in it, alphabetically.
   - New `edit_correction_shape(p_id, p_geojson)`, admin only. It checks the shape as `submit_correction()` does, stores it, and sets the status back to `submitted`, clearing the review.
   - Update §4.7 of `docs/database/design.md`.
2. **Mines kind on Remove.** In `layers.json`, the Mines `kind` value lists `"actions": ["add"]`.
3. **The form.** On Remove here, a **What it is instead** field: a text input with the suggestions from `correction_ground_values()`, optional. It is sent with the correction.
4. **The list.** Each entry shows what the ground is instead, after the action. The chosen entry in Edit mode has **Edit shape**. It loads the shape into the shared draw tool, in point editing, as a boundary edit is. **Save shape** stores it with `edit_correction_shape()` and **Cancel** puts the old one back. Measuring and drawing a correction stay off while it is open.
5. **Click on the map.** While the outlines show, add a transparent fill layer under them. A click inside a correction chooses it: the list switches to its status, scrolls to it and opens it. It takes the click before places and feature cards. Where corrections overlap, the smallest one is chosen.
6. **Tests.**
   - `supabase/tests/test_corrections_local.py` on the local stack: the column check, the two new RPCs and the status reset.
   - Vitest for the form field, the Mines kind on Remove, Edit shape, and the map click choosing a correction.
   - Fix the `CorrectionForm` test that still expects cropland `v3`, as the form is changed here.
   - The catalog suite, `npm run type-check` and `npm run lint`.
7. **Local, then hosted.**
   - Apply the migration to the local stack, and run the browser check against it.
   - Ask before applying it to the hosted project. After approval, apply it with `supabase db push`, and check it with `list_migrations`.
8. **Docs.** `docs/user/using-the-map.md`: the click on an outline, Edit shape, and What it is instead. `docs/user/data.md`: Mines names the kind on Add here only. In the parcel's Design, the instead line says the list grows with typed values.
9. **Browser check** on `localhost:5173` against the local stack, wide and narrow:
   - Open Corrections on Areas. A click inside an outline chooses that correction in the list.
   - Edit shape, move a corner, Save shape: the outline changes and the correction is under Submitted.
   - Draw a Mines correction: Remove here shows no kind and shows What it is instead. Type a new value, save, and the next form offers it.
   - Report any console errors.

## Do not

- Do not show corrections to visitors.
- Do not change how the tiles read corrections, or rebuild tiles.
- Do not remove the kind from existing Mines remove corrections.
- Do not deploy to production.

## Done when

- A click inside an outline opens its correction, and Edit shape saves a new shape and sends the correction back to submitted.
- Remove here on any layer can say what the ground is instead, and Mines asks no kind on Remove here.
- The migration is applied locally and, after approval, hosted.
- The tests pass, and the browser check shows what step 9 lists.
- The user docs and the database design describe the change.
- The task is archived on this branch.

## How to work

- Serve the preview on `localhost:5173`. The Mapbox token and the tiles only allow that origin.
- The Supabase MCP is read-only. Apply the hosted migration with the CLI as the owner.
