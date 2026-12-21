# Parcel: Backlog Bits

Small changes from the Sooty Earth backlog: how the map opens and moves, the basemap, paint, what is under the cursor, layer controls, corrections, the place profile, and photo licences.

*Defined 20 December 2026. It can run beside the [Stats Ledger](stats-ledger.md). No task here needs a tile rebuild or a cloud job.*

## Goal

Each backlog item below is done, or is written down under Deferred with the reason.

## Design

- **The start view** is the last view, kept in the browser. A first visit opens zoomed out over Africa. The app does not ask for the visitor's location.
- **Labels** also shows and hides country borders. On satellite, only Google imagery shows, with the Mapbox labels on top.
- **What is under the cursor** is one lookup, used twice. A small pill at the bottom right names the top place under the cursor, with its latitude, longitude and the zoom. It replaces the hover tooltip. A right-click, or a long press on a touch screen, lists Copy coordinates and every drawn place and card feature under the cursor: hovering one outlines it, and a click opens it.
- **An additional designation** follows [decision record 25](../database/decisions.md#25-management-units-and-additional-designations): a confirmed `overlaps` link and the area's role, with no new link type. The user chose this on 20 December 2026. An admin adds one from the Related tab, which stores the link and sets the role in one step.
- **The profile tabs in edit mode.** Related holds every link, the overlap decisions and the role. Status holds hiding, follow-up flags and the boundary review.
- **"What it is instead"** on a Remove correction offers overgrazing, heavy grazing, erosion, cleared land, cropland, natural vegetation, hillside and rocks, and takes a new value typed in, which is offered from then on. The user chose this on 21 December 2026.

## Deferred

- Sorting an ecoregion's related conservation areas by the area that lies inside the ecoregion. It needs the overlap area of each pair, stored or computed in the database.
- A tree height filter. The Global Forest Watch tiles come already coloured, so the app cannot filter them by height reliably. It needs height tiles from naturewatch-analysis, which is billable work.
- Updating the licences of existing photographs to the restricted licences of task 08. The user does this after task 08.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop`. Task files are written when a task starts.

- [x] [Task 01 — Start view and motion](../archive/tasks/task-01-start-view-and-motion.md) — naturewatch-app
  - *Goal:* The map opens on the last view, or zoomed out over Africa on a first visit. Panels lie over the map and never move it, and moves to a place or a filter glide slowly, as in Google Maps and Google Earth. Run the tests and a browser check.
- [x] [Task 02 — Basemap](../archive/tasks/task-02-basemap.md) — naturewatch-app
  - *Goal:* Labels also shows and hides country borders, on both basemaps. Satellite shows Google imagery only, keeping the labels. Run the tests and a browser check.
- [x] [Task 03 — Paint](../archive/tasks/task-03-paint.md) — naturewatch-app
  - *Goal:* Mines are earth red on both basemaps. The ecoregion fill fades as the map zooms in, as protected-area fills already do. Recognitions stay outlines only. Run the catalog tests and a browser check.
- [x] [Task 04 — Under the cursor](../archive/tasks/task-04-under-the-cursor.md) — naturewatch-app
  - *Goal:* The pill at the bottom right and the right-click list, from one lookup of the places and map features under the cursor. The hover tooltip goes. Run the tests and a browser check.
- [x] [Task 05 — Layer controls](../archive/tasks/task-05-layer-controls.md) — naturewatch-app
  - *Goal:* The Landscape panel can turn every layer off in one click. The Energy settings card can turn power lines off, beside the site groups. Run the catalog tests and a browser check.
- [x] [Task 06 — Corrections](../archive/tasks/task-06-corrections.md) — naturewatch-app
  - *Goal:* A click on a polygon of the corrections mask opens its correction, and in Edit mode its shape can be edited with the shared draw tool. The mining type is hidden when the action is Remove. A Remove correction can say what the ground is instead, from the fixed list. Apply the migration locally, then hosted after approval. Run the tests and a browser check.
- [x] [Task 07 — Related tab and cards](../archive/tasks/task-07-related-tab-and-cards.md) — naturewatch-app
  - *Goal:* In the Related tab, Add a link offers "is an additional designation of". The role control moves from Status to Related. The tree and leaf marks show which place recognises which. Cards in the places list show the designation. Run the tests and a browser check.
- [ ] [Task 08 — Restricted photo licences](../tasks/task-08-restricted-photo-licences.md) — naturewatch-app
  - *Goal:* A photograph from a website or an upload can carry a licence that does not allow reuse, such as one used with permission. The profile credits it, and the database design says where it may be shown. Apply the migration locally, then hosted after approval. Run the tests.

## Done when

Tasks 01–08 have merged into `develop`, the user docs describe the changed controls, and hosted migrations were approved first. The tests pass. No production deploy.
