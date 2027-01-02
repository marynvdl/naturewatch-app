# Analytics

PostHog runs only on test.naturewatch.space, naturewatch.space and sooty.earth (`frontend/naturewatch/src/plugins/posthog.ts`). Autocapture and session replay are set in the PostHog project. Every event carries the viewport size (`$viewport_width`, `$viewport_height`).

## Named events

Each event answers one question, and each user action sends at most one event. No event carries text a person typed.

| Question                                  | Event            | Properties                                                                                |
| ----------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| Do testers find the panels?               | `panel_opened`   | `panel`: places, landscape, measure, timeline (the phone's timeline button), lanes, about |
| Which layers matter?                      | `layer_toggled`  | `layer` (its title), `on`                                                                 |
| Is the timeline used?                     | `year_changed`   | `year`, `via`: slider, lane, play (once when play starts), previous                       |
| Do they find places, and what is missing? | `place_searched` | `results`: how many places match. Sent once for each search text.                         |
|                                           | `place_opened`   | `type` (place type id), `via`: list, map, back                                            |
| Is Measure worth its corner?              | `measure_used`   | `tool`: length, area                                                                      |

The eye toggle in Landscape sends no `layer_toggled`, and the steps of play send no `year_changed`.

## Feedback

**Send feedback** in About opens the PostHog survey whose id the build gets as `VITE_APP_POSTHOG_FEEDBACK_SURVEY`. The deploys in `.github/workflows/fly.yml` set it from the repository variable `POSTHOG_FEEDBACK_SURVEY`. The id is public. Without it, or off the hosts above, the link is not shown. The link opens the survey every time and skips the survey's page and repeat rules. In PostHog the survey is limited to a page that does not exist (`/feedback-only`), so it never shows by itself.

## Adding an event

1. Write down the question it answers. If no decision depends on the answer, do not add it.
2. Add the event and its properties to `TrackedEvents` in `posthog.ts`, and call `track` where the action ends, once per action.
3. Add a row to the table above.
