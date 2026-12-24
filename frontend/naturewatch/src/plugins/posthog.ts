/* eslint-disable import-x/no-named-as-default */
import PostHog from 'posthog-js';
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

// Export the plugin
export default {
  install: (app: App): void => {
    app.config.globalProperties.$posthog = posthogInstance;
  },
};
