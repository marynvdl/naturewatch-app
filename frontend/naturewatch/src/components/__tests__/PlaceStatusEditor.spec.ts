import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PlaceStatusEditor from '@/components/PlaceStatusEditor.vue';
import {
  loadPlaceStatus,
  loadStatusReasons,
  setAreaRole,
  setPlaceAttention,
  setPlaceWithdrawn,
  type PlaceStatus,
} from '@/places/status';
import { loadDesignationIds, loadWithdrawnPlaceIds } from '@/places/api';
import usePlacesStore from '@/store/PlacesStore';

vi.mock('@/places/status', async importOriginal => {
  const actual = await importOriginal<typeof import('@/places/status')>();
  return {
    ...actual,
    loadPlaceStatus: vi.fn(),
    loadStatusReasons: vi.fn(),
    setPlaceWithdrawn: vi.fn(),
    setAreaRole: vi.fn(async () => null),
    setPlaceAttention: vi.fn(),
  };
});

vi.mock('@/places/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/places/api')>();
  return {
    ...actual,
    loadWithdrawnPlaceIds: vi.fn(),
    loadDesignationIds: vi.fn(async () => ({ status: 'ok', ids: [] })),
  };
});

vi.mock('@/places/boundaryReview', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/places/boundaryReview')>();
  return {
    ...actual,
    loadBoundaryReview: vi.fn(async () => ({ status: 'ok', review: null })),
  };
});

const placeId = '33333333-3333-3333-3333-333333333333';

const PUBLISHED: PlaceStatus = {
  withdrawn: false,
  withdrawalReason: null,
  withdrawalNote: null,
  attentionReason: null,
  attentionNote: null,
  areaRole: 'management_unit',
  onAnotherUnit: false,
};

/**
 * Mount the Status tab on the page, where its forms open.
 * @param placeStatus - The status the profile read.
 * @returns The mounted tab.
 */
function mountEditor(placeStatus: PlaceStatus = PUBLISHED) {
  return mount(PlaceStatusEditor, {
    props: { placeId, placeStatus },
    attachTo: document.body,
  });
}

/** The page. */
const page = () => new DOMWrapper(document.body);

/**
 * A button on the tab by its text.
 * @param wrapper - The mounted tab.
 * @param text - The button's text.
 */
function button(wrapper: ReturnType<typeof mountEditor>, text: string) {
  const found = wrapper
    .findAll('.status-place button')
    .find(item => item.text() === text);
  if (!found) throw new Error(`No ${text} button`);
  return found;
}

/**
 * A button in the open form by its text.
 * @param text - The button's text.
 */
function formButton(text: string) {
  const found = page()
    .findAll('.edit-dialog button')
    .find(item => item.text() === text);
  if (!found) throw new Error(`No ${text} button in the form`);
  return found;
}

/**
 * Open a form from its button on the tab.
 * @param wrapper - The mounted tab.
 * @param text - The button's text.
 */
async function openForm(wrapper: ReturnType<typeof mountEditor>, text: string) {
  await button(wrapper, text).trigger('click');
  await flushPromises();
}

describe('Place status editor', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    // jsdom has no scrollIntoView, which the suggestion list calls
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(setPlaceWithdrawn).mockReset().mockResolvedValue(null);
    vi.mocked(setPlaceAttention).mockReset().mockResolvedValue(null);
    vi.mocked(loadPlaceStatus).mockReset();
    vi.mocked(loadStatusReasons).mockImplementation(async kind =>
      kind === 'withdrawal'
        ? ['Inside a bigger park', 'Already captured by other places']
        : ['Boundary looks wrong']
    );
    vi.mocked(loadWithdrawnPlaceIds).mockResolvedValue({
      status: 'ok',
      ids: [placeId],
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('shows two buttons and no fields until a form is opened', async () => {
    const wrapper = mountEditor();
    await flushPromises();
    expect(
      wrapper.findAll('.status-place button').map(item => item.text())
    ).toEqual(['Hide from map', 'Flag for follow-up']);
    expect(wrapper.find('input, textarea').exists()).toBe(false);
  });

  it('hides a place only once a reason is chosen, and takes it off the map', async () => {
    const withdrawn: PlaceStatus = {
      ...PUBLISHED,
      withdrawn: true,
      withdrawalReason: 'Already captured by other places',
      withdrawalNote: 'Inside Kruger.',
    };
    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: withdrawn,
    });
    const store = usePlacesStore();
    const wrapper = mountEditor();
    await openForm(wrapper, 'Hide from map');
    expect(formButton('Hide from map').attributes('disabled')).toBeDefined();

    await page()
      .get('input[name="withdrawal-reason"]')
      .setValue('Already captured by other places');
    await page()
      .get('textarea[name="withdrawal-note"]')
      .setValue('  Inside Kruger. ');
    await formButton('Hide from map').trigger('submit');
    await flushPromises();

    expect(setPlaceWithdrawn).toHaveBeenCalledWith(
      placeId,
      'Already captured by other places',
      'Inside Kruger.'
    );
    expect(wrapper.emitted('changed')).toEqual([[withdrawn]]);
    expect(store.withdrawnIds).toEqual([placeId]);
    expect(store.adminListVersion).toBe(1);
    expect(page().find('.edit-dialog').exists()).toBe(false);
  });

  it('shows why a hidden place is hidden, edits it, and restores it', async () => {
    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: PUBLISHED,
    });
    const wrapper = mountEditor({
      ...PUBLISHED,
      withdrawn: true,
      withdrawalReason: 'Not a place',
      withdrawalNote: 'A road reserve.',
    });
    // The reason is tagged in the profile header, so only the note shows
    expect(wrapper.text()).not.toContain('Not a place');
    expect(wrapper.text()).toContain('Hidden: A road reserve.');

    await openForm(wrapper, 'Edit hiding');
    expect(
      (
        page().get('input[name="withdrawal-reason"]')
          .element as HTMLInputElement
      ).value
    ).toBe('Not a place');
    expect(formButton('Save').exists()).toBe(true);
    await formButton('Cancel').trigger('click');
    await flushPromises();

    await button(wrapper, 'Show on map').trigger('click');
    await flushPromises();
    expect(setPlaceWithdrawn).toHaveBeenCalledWith(placeId, null);
    expect(wrapper.emitted('changed')).toEqual([[PUBLISHED]]);
  });

  it('flags a place and clears the flag', async () => {
    const flagged: PlaceStatus = {
      ...PUBLISHED,
      attentionReason: 'Boundary looks wrong',
    };
    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: flagged,
    });
    const wrapper = mountEditor();
    await openForm(wrapper, 'Flag for follow-up');
    await page()
      .get('input[name="attention-reason"]')
      .setValue('Boundary looks wrong');
    await formButton('Flag for follow-up').trigger('submit');
    await flushPromises();
    expect(setPlaceAttention).toHaveBeenCalledWith(
      placeId,
      'Boundary looks wrong',
      null
    );
    expect(setPlaceWithdrawn).not.toHaveBeenCalled();
    await wrapper.setProps({ placeStatus: flagged });
    expect(
      wrapper.findAll('.status-place button').map(item => item.text())
    ).toEqual(['Hide from map', 'Edit flag', 'Clear flag']);

    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: PUBLISHED,
    });
    await button(wrapper, 'Clear flag').trigger('click');
    await flushPromises();
    expect(setPlaceAttention).toHaveBeenLastCalledWith(placeId, null);
  });

  it('suggests the reasons in use on focus, and takes a new one typed', async () => {
    const wrapper = mountEditor();
    await flushPromises();
    expect(loadStatusReasons).toHaveBeenCalledWith('withdrawal');
    expect(loadStatusReasons).toHaveBeenCalledWith('attention');
    await openForm(wrapper, 'Hide from map');
    const input = page().get('input[name="withdrawal-reason"]');
    await input.trigger('focus');
    await flushPromises();
    const items = [...document.querySelectorAll('.suggest-item')].map(item =>
      item.textContent?.trim()
    );
    expect(items).toEqual([
      'Inside a bigger park',
      'Already captured by other places',
    ]);

    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: PUBLISHED,
    });
    vi.mocked(loadStatusReasons).mockClear();
    await input.setValue('  Merged into its neighbour ');
    await formButton('Hide from map').trigger('submit');
    await flushPromises();
    expect(setPlaceWithdrawn).toHaveBeenCalledWith(
      placeId,
      'Merged into its neighbour',
      null
    );
    // The reasons are read again after a change
    expect(loadStatusReasons).toHaveBeenCalledTimes(2);
  });

  it('says the role, and changes it only where the area is on another unit', async () => {
    const alone = mountEditor();
    expect(alone.get('.status-role').text()).toBe('Management unit.');
    expect(alone.text()).not.toContain('Make it');
    alone.unmount();

    const unit: PlaceStatus = { ...PUBLISHED, onAnotherUnit: true };
    const designation: PlaceStatus = {
      ...PUBLISHED,
      areaRole: 'additional_designation',
    };
    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: designation,
    });
    const wrapper = mountEditor(unit);
    await button(wrapper, 'Make it an additional designation').trigger('click');
    await flushPromises();
    expect(setAreaRole).toHaveBeenLastCalledWith(
      placeId,
      'additional_designation'
    );
    expect(loadDesignationIds).toHaveBeenCalled();
    expect(wrapper.emitted('changed')).toEqual([[designation]]);

    await wrapper.setProps({ placeStatus: designation });
    expect(wrapper.get('.status-role').text()).toContain(
      'Additional designation'
    );
    vi.mocked(setAreaRole).mockResolvedValueOnce('Not now.');
    await button(wrapper, 'Make it a management unit').trigger('click');
    await flushPromises();
    expect(setAreaRole).toHaveBeenLastCalledWith(placeId, 'management_unit');
    expect(wrapper.get('[role="alert"]').text()).toBe('Not now.');
  });

  it('has no role on a place that is not a conservation area', () => {
    const wrapper = mountEditor({ ...PUBLISHED, areaRole: null });
    expect(wrapper.find('.status-role').exists()).toBe(false);
  });

  it('takes a suggested reason chosen with a slow press', async () => {
    const wrapper = mountEditor();
    await flushPromises();
    await openForm(wrapper, 'Hide from map');
    vi.useFakeTimers();
    const input = page().get('input[name="withdrawal-reason"]');
    (input.element as HTMLInputElement).focus();
    await input.trigger('focus');
    await flushPromises();
    const item = [...document.querySelectorAll('.suggest-item')].find(
      element => element.textContent?.trim() === 'Inside a bigger park'
    ) as HTMLElement;

    // The press must not take focus from the field
    const press = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    item.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    vi.advanceTimersByTime(400);
    await flushPromises();
    item.click();
    await flushPromises();

    expect((input.element as HTMLInputElement).value).toBe(
      'Inside a bigger park'
    );
    expect(formButton('Hide from map').attributes('disabled')).toBeUndefined();
    vi.useRealTimers();
  });

  it('shows why a change failed, and keeps the form open', async () => {
    vi.mocked(setPlaceAttention).mockResolvedValue(
      'Only an admin can flag a place.'
    );
    const wrapper = mountEditor();
    await openForm(wrapper, 'Flag for follow-up');
    await page().get('input[name="attention-reason"]').setValue('Other');
    await formButton('Flag for follow-up').trigger('submit');
    await flushPromises();
    expect(page().get('.edit-dialog [role="alert"]').text()).toBe(
      'Only an admin can flag a place.'
    );
    expect(wrapper.emitted('changed')).toBeUndefined();
  });
});
