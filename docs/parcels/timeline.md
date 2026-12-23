# Parcel: Timeline

The timeline shows which years each layer on the map covers, and where a layer carries an earlier year forward.

*Defined 23 December 2026, from a mockup the user reviewed. The user chose the lanes that grow the timeline upward (variant G). It can run beside the [Stats Ledger](stats-ledger.md). No task here needs a tile rebuild or a cloud job. Reopened on 23 December 2026 for task 02, after task 01 merged in #563, and again for task 03, which finishes the phone layout task 02 started.*

## Goal

With a layer on, the map says which years it has data for, which years show an earlier year, and which years it is not drawn at all.

## Design

- **One place to control, one place to inform.** The Landscape panel holds every per-layer control. The timeline holds one control, the year for the whole map. Its lanes only inform.
- **Snapshot layers carry backwards.** Built, Roads and Energy have one year each, and show it in every year of the timeline. The user chose this on 23 December 2026.
- **Coverage follows the map.** A lane is worked out with `resolveLayerYear()`, the same function that picks the tiles, so a lane never disagrees with what is drawn.

## Deferred

- **A year-range filter** for feature layers whose features carry a year, such as dams built between 1990 and 2000. It runs in the browser on `yearProperty`, needs no rebuild, and belongs in the layer's settings card beside Kinds. The lane would then show the filtered span. Raster layers such as tree loss would need tiles before 2015, which is billable work.
- **A lane's icon opening that layer's settings card** in the Landscape panel.

## Tasks

Do one task at a time, in this order. Each task is one branch and one pull request into `develop`. Task files are written when a task starts.

- [x] [Task 01 — Timeline coverage lanes](../archive/tasks/task-01-timeline-coverage-lanes.md) — naturewatch-app
  - *Goal:* A button on the timeline grows it upward to show one lane per layer that is on, with a dot for each year, and a badge counts the layers carried or missing in the selected year. Snapshot layers carry their year backwards. The Years line leaves the settings card. Run the tests and a browser check.
- [x] [Task 02 — Narrow timeline](../archive/tasks/task-02-narrow-timeline.md) — naturewatch-app
  - *Goal:* On a narrow screen the timeline spans the map, with its slider and lanes fitted to the width, and the corner controls sit above it. Every control stays on screen. Run the tests and a browser check.
- [ ] [Task 03 — Phone circles](../tasks/task-03-phone-circles.md) — naturewatch-app
  - *Goal:* On a phone the Places, Landscape and Measure circles are 64px, and Measure sits clear above the zoom, compass and locate controls. Run the tests and a browser check.

## Done when

Tasks 01 to 03 have merged into `develop`, the user docs describe the lanes, and the tests pass. No production deploy.
