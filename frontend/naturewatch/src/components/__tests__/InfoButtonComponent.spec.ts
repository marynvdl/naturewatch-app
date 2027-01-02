import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { canSendFeedback, openFeedback } from '@/plugins/posthog';
import InfoButtonComponent from '../InfoButtonComponent.vue';

vi.mock('@/plugins/posthog', () => ({
  canSendFeedback: vi.fn(() => false),
  openFeedback: vi.fn(),
  track: vi.fn(),
}));

/** The Send feedback button in About, if it is there. */
function feedbackLink(wrapper: ReturnType<typeof mount>) {
  return wrapper
    .findAll('button')
    .find(button => button.text() === 'Send feedback');
}

describe('About dialog', () => {
  it('has no Send feedback button without a survey', () => {
    const wrapper = mount(InfoButtonComponent);
    expect(feedbackLink(wrapper)).toBeUndefined();
  });

  it('opens the survey from Send feedback', async () => {
    vi.mocked(canSendFeedback).mockReturnValue(true);
    HTMLDialogElement.prototype.close ??= vi.fn();
    const wrapper = mount(InfoButtonComponent);
    await feedbackLink(wrapper)?.trigger('click');
    expect(openFeedback).toHaveBeenCalled();
  });
});
