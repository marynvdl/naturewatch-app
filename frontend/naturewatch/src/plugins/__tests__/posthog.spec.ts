import { afterEach, describe, expect, it, vi } from 'vitest';

const capture = vi.fn();
const displaySurvey = vi.fn();
const init = vi.fn(() => ({ capture, displaySurvey }));

vi.mock('posthog-js', () => ({
  default: { init },
  DisplaySurveyType: { Popover: 'popover' },
}));

/** Load the plugin afresh, as the page at this hostname would. */
async function loadAt(hostname: string, survey = '') {
  vi.resetModules();
  vi.stubGlobal('location', { ...window.location, hostname });
  vi.stubEnv('VITE_APP_POSTHOG_FEEDBACK_SURVEY', survey);
  return import('../posthog');
}

describe('PostHog plugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it('sends nothing and offers no feedback off the live hosts', async () => {
    const posthog = await loadAt('localhost', 'survey-1');
    posthog.track('measure_used', { tool: 'area' });
    posthog.openFeedback();

    expect(init).not.toHaveBeenCalled();
    expect(posthog.canSendFeedback()).toBe(false);
  });

  it('passes a named event on to PostHog on a live host', async () => {
    const posthog = await loadAt('sooty.earth');
    posthog.track('layer_toggled', { layer: 'Fire', on: true });

    expect(capture).toHaveBeenCalledWith('layer_toggled', {
      layer: 'Fire',
      on: true,
    });
  });

  it('opens the survey only when the build has its id', async () => {
    const without = await loadAt('sooty.earth');
    expect(without.canSendFeedback()).toBe(false);
    without.openFeedback();
    expect(displaySurvey).not.toHaveBeenCalled();

    const withId = await loadAt('sooty.earth', 'survey-1');
    expect(withId.canSendFeedback()).toBe(true);
    withId.openFeedback();
    expect(displaySurvey).toHaveBeenCalledWith('survey-1', {
      displayType: 'popover',
      ignoreConditions: true,
      ignoreDelay: true,
    });
  });
});
