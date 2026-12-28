# Task 01 — Fit the window

Parcel: [Sooty Earth UI](../../parcels/sooty-earth-ui.md).

Repository: naturewatch-app.

## Goal

On every size in the parcel's size set, no map control covers another, and every control can be reached. Windows that are wider than a phone but short or small get the compact tier. The circles are slightly smaller, and Landscape sits just below Account.

## Facts already stored

From the code on 28 December 2026:

- **Breakpoints.** Every layout rule switches at `(max-width: 720px)`. Nothing looks at height. Six files repeat the query string: `MapComponent.vue`, `DrawerComponent.vue`, `PlacesBarComponent.vue`, `PlaceLandscape.vue`, `usePlaceBoundaries.ts` and `BlobButton.vue`.
- **Circles.** Places and Landscape are 112px with a 20px label. Measure is 74.667px with a 13.333px label, sitting `right: 96px; bottom: 18px` at z-index 15, above Landscape at 14 (`MapComponent.vue`). On a phone all three are 64px with an 11px label.
- **The Landscape panel** starts at `--panel-inset-top: 116px` and is capped at `calc(100dvh - 150px)` (`BlobButton.vue`, `.is-right :deep(.layer-panel)`). At 624px tall it ends 34px from the bottom, under the Measure circle and the Info button.
- **One panel at a time.** `closeOthers` in `MapComponent.vue` closes Places, Landscape and Measure when another opens, on phones only.
- **The map set chips** sit at `top: 256px` under the Landscape circle, or under the open panel (`setsTop`).
- **Account** is a 32px button at `top: 12px; right: 12px`, shown only when signed in (`SideButtonsComponent.vue`). Landscape's circle starts at `top: 132px`.
- **Panel text.** `.panel-heading` is 25px serif (`styles/visual.css`).
- **The browser check** runs 1440×900 and 390×844 only (`scripts/browser-check.mjs`, `VIEWPORTS`).

## Decided

The user chose on 28 December 2026:

- **A compact tier** for short or small windows, and **all circles slightly smaller** in the full tier too.
- **Account stays in the top right corner.** The Landscape circle moves up to just below it, in the same place whether or not Account shows.

Added by the user on 28 December 2026, after trying the branch:

- **The Landscape list's scrollbar starts below the heading and the corner circle.**
- **On a phone the corner controls stay in their corners.** Labels and the basemap stay at the bottom left. The zoom column, Info and Measure stay at the bottom right, and none of them rise with the timeline. Landscape sits below Account, as in the other tiers, and its panel stops above the Measure circle.
- **On a phone the timeline opens from a button.** A pill at the bottom shows the selected year. It opens the timeline across the map. The close button at its end, a click on the map, or Escape hides it.

## Do this

1. **One place for the tiers.** `src/components/screenTiers.ts`, beside `startView.ts`, exports the phone and compact media queries. Every file that repeats `(max-width: 720px)` uses it. The CSS keeps literal `@media` lines, with one comment naming the module.
   - Phone: `(max-width: 720px)`.
   - Compact: `(min-width: 721px) and ((max-height: 820px) or (max-width: 1366px))`.
2. **Circle sizes.** Full: Places and Landscape 96px, Measure 64px. Compact: 80px and 53px. Phone stays 64px. Labels scale with the circles (20px at 112px). The offsets and `--panel-inset-*` follow the circles.
3. **Landscape below Account.** `.blob-layers` starts at about `top: 52px` in the full and compact tiers. `--panel-inset-top`, `.map-sets` and `setsTop` follow it.
4. **Compact panels**, on top of the full layout:
   - `.panel-heading` 21px. Layer rows and panel padding about 15% tighter. No click target below 24px.
   - Chips, Labels, the basemap button and Info keep their size and move with the circles.
5. **The Landscape panel stops above the Measure row**, in the full and compact tiers. Its max height becomes the window height minus its top inset, minus the Measure circle's height and bottom offset, minus 8px. It scrolls inside, as it does now.
6. **Short windows open one panel at a time.** `closeOthers` also applies at 640px tall or less, where the capped Landscape list shows only a few rows. If the size-set check shows a collision this rule misses, raise the height threshold rather than adding a new rule, and say so in the pull request.
7. **The size set in the browser check.** `browser-check.mjs` gets `--sizes set`, which runs the parcel's six sizes in place of the default two. The default stays 1440×900 and 390×844. The skill's `SKILL.md` mentions the option in one line.
8. **Check.** Run the browser check with `--sizes set` on `/`, with a steps module that opens Places, Landscape and Measure one at a time and then all together. Read every screenshot. Report overlaps, cut-off text and anything unreachable. Fix and re-run until none are left.
9. **Tests.** The catalog vitest suite, `npm run type-check` and `npm run lint`. Add a unit test for the tier queries if the module holds any logic beyond the strings.
10. **Beta.** After the merge, and only after the user says go, redeploy with `gh workflow run fly.yml --ref develop`. Then run the browser check at 1090×624 against `https://sooty.earth/`.

## Cost

No cloud work. The redeploy is one remote build and one Test suite run.

## Do not

- Do not change the phone layout, apart from importing the shared query.
- Do not change the full tier's sizes beyond the circles and the Landscape position.
- Do not hide or remove a control to make room. Every existing control stays visible.
- Do not restyle the map controls, the timeline or Turn all off. Those belong to task 02.
- Do not commit screenshots.

## Done when

- All six sizes in the set show no overlap with each panel open, and with all of them open.
- The after-change checks in the [design principles](../../design-principles.md) are met: panels open and closed, every size in the set, several layers on, controls stay put, keyboard and touch work.
- Tests, type-check and lint pass.
- The beta is redeployed after the user's go, and sooty.earth at 1090×624 matches the local check.

## How to work

Plan from this file. It is the plan once approved. Show the screenshots that changed when reporting. Archive the task on this branch when the beta check is done.

## Run record

28 December 2026. Code merged in #581. Task 02 (#582) merged before the redeploy, so one beta redeploy shipped both, as the user chose.

| | |
| --- | --- |
| Beta redeploy | workflow run 52272782741, manual on `develop` after the develop push run 52272024993 had succeeded. Test suite and Deploy Beta App succeeded; the other deploys skipped |
| Checks | sooty.earth returns 200 with `x-robots-tag`. The browser check `--sizes set` against https://sooty.earth, with Places, Landscape, Measure and the lanes open one at a time and together: no console errors or failed requests at any size. At 1090×624 the Landscape panel stops above the right-hand column, the Measure tools open beside their button, and the timeline and status strip are clear, as in the local check |
| Cost | one remote build and one Test suite run |
