# Parcel: Sooty Earth UI

Fits the map's controls to the windows beta testers actually use, cleans up the map controls, and shows what testers do, what they say and what changed.

*Defined on 28 December 2026, from the user's request after PostHog replays showed a tester's Landscape panel running under Measure. Every task follows the [UI design principles](../design-principles.md).*

## Goal

On every window size in the size set, no control covers another, and each control keeps its place when a panel opens or closes. PostHog answers a few named questions about how testers use the map. Testers can send feedback from the app and see what is new since their last visit.

## Design

- **Sizes are CSS pixels.** Operating systems scale pages on top of the browser's zoom. A 1920×1080 Windows laptop at 125% shows a 1536×864 window, and at 150% a 1280×720 window, before the tabs and toolbar take their share. Layout is judged against the window the page gets, never against one person's screen.
- **The size set.** 1440×900, 1536×730, 1366×650, 1280×600, 1090×624 (the reported screen), 390×844 (phone). The heights allow for the browser's tabs and toolbar. A change to the map's layout is checked at each size with Places, Landscape, Measure and the timeline lanes open one at a time, and all together. PostHog's viewport width and height show which sizes testers really have, and the set follows them.
- **Three size tiers.** Phone (720px wide or less) keeps its layout. Compact covers wider windows that are short or small (820px tall or less, or 1366px wide or less), with smaller circles, headings and panel rows. Full covers everything larger. All circles get slightly smaller in every tier except phone. Click targets stay at least 24px.
- **Height counts as much as width.** A panel stops above the controls below it and scrolls inside. When a window is too short for two open panels, opening one closes the others, as it already does on a phone.
- **Fixed places.** The Account button stays in the top right corner when signed in. The Landscape circle sits just below it, in the same place whether or not Account shows. Map controls share one round button style in one column.
- **Named events, not everything.** A handful of events, each answering one question, sit beside PostHog's autocapture and session replay. The event list lives in `docs/analytics.md` (task 03).
- **Feedback through PostHog Surveys.** Each answer is linked to the tester's session replay. It opens from the Info dialog and the What's new card. There is no permanent feedback button on the map.
- **What's new is a file in the repo.** Short dated entries are shown once per browser. A pull request that ships a change testers will notice adds an entry, and the beta shows it at the next redeploy.
- **Outside the tasks.** The user sets up PostHog: test-user filtering, session replay with masked inputs, a "Short windows" replay filter, one beta dashboard, and the Feedback survey. Then a short weekly look at feedback and replays turns findings into task lines here or into Deferred.

## Deferred

- Screenshots of the size set compared automatically in CI.
- Fluid sizes with `clamp()` in place of fixed tiers.

## Tasks

Do one task at a time, in this order. Start a task only after the one above it has merged. Each task is one branch and one pull request into `develop`. Task files are written when a task starts.

- [x] [Task 01 — Fit the window](../archive/tasks/task-01-fit-the-window.md) — naturewatch-app
  - *Goal:* Tier queries in one module. The compact tier, and slightly smaller circles. Landscape just below Account. The Landscape panel stops above the Measure row. Short windows open one panel at a time. `browser-check.mjs` runs the size set.
- [x] [Task 02 — Map controls](../archive/tasks/task-02-map-controls.md) — naturewatch-app
  - *Goal:* Info and the Mapbox controls share the round button style in one column. Nothing covers the Mapbox logo, and the cursor strip clears every panel. The timeline is centred. "Turn all off" becomes an icon toggle at the top right of the Landscape panel that turns the same layers back on. The lanes button loses its badge, and the lanes close on a map click. The map-set chips keep one place per layout.
- [x] [Task 03 — PostHog events and feedback](../archive/tasks/task-03-posthog.md) — naturewatch-app
  - *Goal:* A `track` helper and six named events, listed in `docs/analytics.md`. A "Send feedback" button in the Info dialog opens the PostHog survey.
- [ ] Task 04 — What's new — naturewatch-app
  - *Goal:* `whatsNew.json` and a dismissible card that shows entries newer than the browser last saw, with a link to feedback.
- [ ] Task 05 — PostHog reverse proxy — naturewatch-app
  - *Goal:* PostHog's requests go through the app's own address (`/ingest`, passed on by FastAPI), so Safari's tracking protection and ad blockers no longer drop testers' events and replays. `plugins/posthog.ts` points at it in place of the old `app.posthog.com`. *Added on 29 December 2026, after the user's own Safari session sent nothing while Chrome recorded.*
