import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DOMWrapper,
  flushPromises,
  mount,
  type VueWrapper,
} from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PlaceLinksEditor from '@/components/PlaceLinksEditor.vue';
import {
  loadDesignationIds,
  loadPlaceLinks,
  searchPlaces,
  setPlaceRelationship,
  type PlaceSummary,
} from '@/places/api';
import {
  loadPlaceStatus,
  setAreaRole,
  type PlaceStatus,
} from '@/places/status';

vi.mock('@/places/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/places/api')>();
  return {
    ...actual,
    loadPlaceLinks: vi.fn(),
    searchPlaces: vi.fn(),
    setPlaceRelationship: vi.fn(),
    loadDesignationIds: vi.fn(async () => ({ status: 'ok', ids: [] })),
  };
});

vi.mock('@/places/status', async importOriginal => {
  const actual = await importOriginal<typeof import('@/places/status')>();
  return {
    ...actual,
    loadPlaceStatus: vi.fn(),
    setAreaRole: vi.fn(async () => null),
  };
});

vi.mock('@/places/mainPhotos', () => ({
  mainPhotoOf: () => null,
  requestMainPhotos: vi.fn(),
}));

const placeId = '11111111-1111-1111-1111-111111111111';
const unitId = '22222222-2222-2222-2222-222222222222';

const UNIT: PlaceStatus = {
  withdrawn: false,
  withdrawalReason: null,
  withdrawalNote: null,
  attentionReason: null,
  attentionNote: null,
  areaRole: 'management_unit',
  onAnotherUnit: false,
};

/** A search result. */
function found(id: string, name: string, type: string): PlaceSummary {
  return {
    id,
    name,
    designation: null,
    iso3: 'ZAF',
    area_km2: 100,
    cropland_percent: null,
    place_type_id: type,
  };
}

let wrapper: VueWrapper | null = null;
const body = () => new DOMWrapper(document.body);

/**
 * Mount the Related tab in edit mode.
 * @param placeStatus - The place's status.
 * @param placeTypeId - The place's type.
 */
async function mountEditor(
  placeStatus: PlaceStatus | null = UNIT,
  placeTypeId = 'conservation_area'
) {
  wrapper = mount(PlaceLinksEditor, {
    props: { placeId, placeName: 'North Dartmoor', placeTypeId, placeStatus },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

/** Open Add. */
async function openAdd() {
  await wrapper!.get('.links-open').trigger('click');
  await flushPromises();
}

/** The link types offered. */
const offeredTypes = () =>
  [...body().get<HTMLSelectElement>('#link-type').element.options].map(option =>
    option.text.trim()
  );

/**
 * Choose a link type, search, and pick the first result.
 * @param label - The link type.
 */
async function choose(label: string) {
  const select = body().get<HTMLSelectElement>('#link-type');
  await select.setValue(String(offeredTypes().indexOf(label)));
  vi.useFakeTimers();
  await body().get('#link-place').setValue('Dart');
  await vi.advanceTimersByTimeAsync(300);
  vi.useRealTimers();
  await flushPromises();
  const item = document.body.querySelector<HTMLElement>('.suggest-item');
  item?.click();
  await flushPromises();
}

/** Press Add in the window. */
async function submit() {
  await body().get('.edit-form').trigger('submit');
  await flushPromises();
}

// The combobox scrolls its highlighted item into view.
Element.prototype.scrollIntoView = vi.fn();

describe('PlaceLinksEditor', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(loadPlaceLinks).mockResolvedValue({ status: 'ok', links: [] });
    vi.mocked(searchPlaces).mockResolvedValue({
      status: 'ok',
      places: [
        found(
          '33333333-3333-3333-3333-333333333333',
          'Dart Valley',
          'ramsar_site'
        ),
        found(unitId, 'Dartmoor', 'conservation_area'),
      ],
    });
    vi.mocked(setPlaceRelationship).mockReset().mockResolvedValue({
      status: 'ok',
    });
    vi.mocked(setAreaRole).mockReset().mockResolvedValue(null);
    vi.mocked(loadPlaceStatus).mockReset();
    vi.mocked(loadDesignationIds).mockClear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  it('offers the designation links between conservation areas only', async () => {
    await mountEditor();
    await openAdd();
    expect(offeredTypes()).toContain('Is an additional designation of');
    expect(offeredTypes()).toContain('Has additional designation');
    wrapper!.unmount();

    await mountEditor(null, 'ramsar_site');
    await openAdd();
    expect(offeredTypes()).not.toContain('Is an additional designation of');
    expect(offeredTypes()).toContain('Overlaps');
  });

  it('reads the chosen link out with the marks', async () => {
    await mountEditor();
    await openAdd();
    await choose('Recognised by');
    const line = body().get('[data-readout]');
    expect(
      line.findAll('span:not(.place-mark)').map(part => part.text())
    ).toEqual(['North Dartmoor', 'recognised by', 'Dart Valley']);
    expect(line.find('.place-mark.is-open').attributes('aria-label')).toBe(
      'North Dartmoor'
    );
    expect(line.find('.place-mark.is-related').attributes('aria-label')).toBe(
      'Dart Valley'
    );
  });

  it('makes this place an additional designation in one step', async () => {
    const form = await mountEditor();
    await openAdd();
    await choose('Is an additional designation of');
    // Only conservation areas are offered
    expect(body().get('[data-readout]').text()).toContain('Dartmoor');
    expect(body().get('[data-readout]').text()).not.toContain('Dart Valley');
    await submit();
    expect(setPlaceRelationship).toHaveBeenCalledWith(
      placeId,
      'overlaps',
      unitId,
      'confirmed'
    );
    expect(setAreaRole).toHaveBeenCalledWith(placeId, 'additional_designation');
    expect(loadDesignationIds).toHaveBeenCalled();
    expect(document.body.querySelector('.edit-form')).toBeNull();
    expect(form.emitted('changed')).toHaveLength(1);
  });

  it('makes the chosen place the designation, and shows a refusal', async () => {
    vi.mocked(setAreaRole).mockResolvedValueOnce('Dartmoor is hidden.');
    await mountEditor();
    await openAdd();
    await choose('Has additional designation');
    await submit();
    expect(setAreaRole).toHaveBeenCalledWith(unitId, 'additional_designation');
    expect(body().get('.edit-form').text()).toContain(
      'The link is saved, but Dartmoor is hidden.'
    );
  });

  it('says the role, and changes it only where the area is on another unit', async () => {
    const alone = await mountEditor();
    expect(alone.get('.links-role').text()).toBe('Management unit.');
    expect(alone.text()).not.toContain('Make it');
    alone.unmount();

    const designation: PlaceStatus = {
      ...UNIT,
      areaRole: 'additional_designation',
    };
    vi.mocked(loadPlaceStatus).mockResolvedValue({
      status: 'ok',
      placeStatus: designation,
    });
    const form = await mountEditor({ ...UNIT, onAnotherUnit: true });
    const make = form
      .findAll('button')
      .find(item => item.text() === 'Make it an additional designation')!;
    await make.trigger('click');
    await flushPromises();
    expect(setAreaRole).toHaveBeenLastCalledWith(
      placeId,
      'additional_designation'
    );
    expect(form.emitted('statusChanged')).toEqual([[designation]]);

    await form.setProps({ placeStatus: designation });
    expect(form.get('.links-role').text()).toContain('Additional designation');
    vi.mocked(setAreaRole).mockResolvedValueOnce('Not now.');
    await form
      .findAll('button')
      .find(item => item.text() === 'Make it a management unit')!
      .trigger('click');
    await flushPromises();
    expect(setAreaRole).toHaveBeenLastCalledWith(placeId, 'management_unit');
    expect(form.get('.links-role [role="alert"]').text()).toBe('Not now.');
  });

  it('has no role line for another place type', async () => {
    const form = await mountEditor({ ...UNIT, areaRole: null }, 'ramsar_site');
    expect(form.find('.links-role').exists()).toBe(false);
  });
});
