# Task 03 — PostHog events and feedback

Parcel: [Sooty Earth UI](../../parcels/sooty-earth-ui.md).

Repository: naturewatch-app. Task 02 merged in #582, and the beta was redeployed on 28 December 2026.

## Goal

A few named events show how testers use the map, each answering one question. A "Send feedback" button in the About dialog opens a PostHog survey, and each answer is linked to the tester's session replay.

## Facts already stored

From the code on 28 December 2026:

- **PostHog** (`posthog-js` 1.456) starts in `plugins/posthog.ts`, only on test.naturewatch.space, naturewatch.space and sooty.earth. `usePosthog()` returns the instance, or nothing anywhere else. Autocapture and session replay come from the PostHog project settings. The app sends one event of its own, `$pageview` (`router.ts`). Every event already carries `$viewport_width` and `$viewport_height`.
- **The token** reaches the build as `VITE_APP_POSTHOG_TOKEN`: a `Dockerfile` build argument, set from a GitHub secret in each of the three `fly.yml` deploys.
- **Panels** open in `MapComponent.vue`: `togglePlaces`, `toggleLayers`, `toggleMeasure`, and `openPhoneTimeline` on a phone. The lanes open through `TimelineStore.setLanesOpen`. About opens with `open()` in `InfoButtonComponent.vue`.
- **Layers** turn on and off through `MapLayerStore.toggleLayerVisibility(title)`, called from `DrawerComponent.vue`.
- **Years** change in `TimelineComponent.vue`:
  - the slider settles in `endGesture`;
  - a lane click goes through `pickYear`;
  - play starts in `togglePlay`;
  - the previous-year button goes through `jumpToPreviousYear`.
- **Place search** is the text box in `PlacesBarComponent.vue`. The list query waits for typing to pause, and `refreshList` sets `matchTotal` from the result.
- **Places open** through `PlacesStore.open(id, source)`, where `source` is `list` or `map`. `goBack` steps through the history. The store does not know a place's type. The profile (`PlaceProfileComponent.vue`) reads it when it loads the place.
- **Measure** turns a length or area tool on in `toggleMode` (`MeasureComponent.vue`).
- **Surveys.** `posthog.displaySurvey(id)` shows a survey as a popover. It needs a survey whose type is "API" or "Feedback button".

## Decided

The user chose on 28 December 2026: feedback goes through PostHog Surveys, opened from the About dialog, with no permanent feedback button on the map. The user makes the survey in PostHog.

## Do this

1. **`track(event, properties)`** in `plugins/posthog.ts`. It calls `capture` on the instance and does nothing when PostHog did not start.
2. **Six events**, each sent once per action:

   | Question                                  | Event            | Properties                                                  | Sent from                                                                                                |
   | ----------------------------------------- | ---------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
   | Do testers find the panels?               | `panel_opened`   | `panel`: places, landscape, measure, timeline, lanes, about | the four toggles in `MapComponent.vue` (on open only), `setLanesOpen(true)`, About's `open()`            |
   | Which layers matter?                      | `layer_toggled`  | `layer` (title), `on`                                       | `toggleLayerVisibility`. The eye toggle sends nothing.                                                   |
   | Is the timeline used?                     | `year_changed`   | `year`, `via`: slider, lane, play, previous                 | `endGesture`, `pickYear`, `jumpToPreviousYear`, and `togglePlay` once when play starts, not at each step |
   | Do they find places, and what is missing? | `place_searched` | `results` (count). No search text.                          | `refreshList`, when a search box query returns, once for each settled query                              |
   |                                           | `place_opened`   | `type`, `via`: list, map, back                              | the profile, once it has read the place's type. `open` and `goBack` record `via`.                        |
   | Is Measure worth its corner?              | `measure_used`   | `tool`: length, area                                        | `toggleMode`, when a tool turns on                                                                       |

   The search text stays out, because testers can type anything into it.

3. **Send feedback.** A text button in the About dialog, beside the feedback email, calls `displaySurvey` with the id from `VITE_APP_POSTHOG_FEEDBACK_SURVEY` and closes the dialog. Without the id, or off the PostHog hosts, the button is not shown.
4. **Deploy wiring.** `Dockerfile` gains the `VITE_APP_POSTHOG_FEEDBACK_SURVEY` build argument. The three `fly.yml` deploys pass it from the repository variable `POSTHOG_FEEDBACK_SURVEY` (`${{ vars.POSTHOG_FEEDBACK_SURVEY }}`). The id is public and is not a secret. The user adds the variable in GitHub once the survey exists, and until then the button stays hidden.
5. **`docs/analytics.md`** (new) holds the event table and how to add an event. It is the one place for that list. `docs/user/using-the-map.md` gets one sentence on Send feedback.
6. **Tests:**
   - `track` does nothing without PostHog, and passes the event when PostHog is there;
   - `place_opened` after `open` and after `goBack`;
   - the Send feedback button is hidden without a survey id.

## Done when

- The six events are sent from the places above, and each user action sends at most one event.
- The catalog suite, the type check, lint and the tests above pass.
- The design principles' after-change checks pass for the About dialog: it is still left-aligned, and the button matches the dialog's link style.
- After the develop deploy, PostHog Live events on test.naturewatch.space show each event, and Send feedback opens the survey once the variable is set.
