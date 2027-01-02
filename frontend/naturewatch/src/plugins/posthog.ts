/* eslint-disable import-x/no-named-as-default */
import PostHog, { DisplaySurveyType } from 'posthog-js';
/* eslint-enable import-x/no-named-as-default */
import type { App } from 'vue';

// Initialize PostHog and export the instance
const token = import.meta.env.VITE_APP_POSTHOG_TOKEN;

let posthogInstance: typeof PostHog;

const allowedHostnames = [
  'test.naturewatch.space',
  'naturewatch.space',
  'sooty.earth',
];
if (allowedHostnames.includes(window.location.hostname)) {
  posthogInstance = PostHog.init(token || 'default-token', {
    api_host: 'https://app.posthog.com',
  }) as typeof PostHog;
}

/**
 * Get the PostHog instance.
 * @returns The PostHog instance.
 */
export function usePosthog() {
  return posthogInstance;
}

/** The named events and their properties, listed in docs/analytics.md. */
export interface TrackedEvents {
  panel_opened: {
    panel: 'places' | 'landscape' | 'measure' | 'timeline' | 'lanes' | 'about';
  };
  layer_toggled: { layer: string; on: boolean };
  year_changed: { year: number; via: 'slider' | 'lane' | 'play' | 'previous' };
  place_searched: { results: number };
  place_opened: { type: string | null; via: 'list' | 'map' | 'back' };
  measure_used: { tool: 'length' | 'area' };
}

/**
 * Send a named event. It does nothing where PostHog did not start.
 * @param event - The event name.
 * @param properties - Its properties.
 */
export function track<E extends keyof TrackedEvents>(
  event: E,
  properties: TrackedEvents[E]
): void {
  posthogInstance?.capture(event, properties);
}

/** The feedback survey's id, or an empty string when this build has none. */
export const feedbackSurveyId: string =
  import.meta.env.VITE_APP_POSTHOG_FEEDBACK_SURVEY ?? '';

/** Whether this page can open the feedback survey. */
export function canSendFeedback(): boolean {
  return !!posthogInstance && feedbackSurveyId !== '';
}

/**
 * Open the feedback survey as a popover, every time it is asked for.
 * The survey's own page and repeat rules in PostHog are skipped: they only
 * keep it from showing by itself.
 */
export function openFeedback(): void {
  if (!canSendFeedback()) return;
  posthogInstance.displaySurvey(feedbackSurveyId, {
    displayType: DisplaySurveyType.Popover,
    ignoreConditions: true,
    ignoreDelay: true,
  });
}

// Export the plugin
export default {
  install: (app: App): void => {
    app.config.globalProperties.$posthog = posthogInstance;
  },
};
