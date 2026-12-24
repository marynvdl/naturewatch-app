import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import PlacesBarComponent from '@/components/PlacesBarComponent.vue';
import {
  loadPilotPlaceFilterStats,
  loadPilotPlaceRank,
  loadPilotPlaceWindow,
  loadPilotPlaceWindowCount,
  loadPlaceRelease,
  loadPlaceSearchWindow,
} from '@/places/api';
import {
  CROPLAND_FULL,
  filterPlaces,
  sortPlaces,
  type PlaceSort,
} from '@/places/display';
import { mainPhotoOf, requestMainPhotos } from '@/places/mainPhotos';
import { loadSuggestedCounts } from '@/places/images';
import { loadBoundaryNotes, type BoundaryNote } from '@/places/boundaryReview';
import { loadOverlapNotes, type OverlapNote } from '@/places/overlapReview';
import usePlacesStore from '@/store/PlacesStore';
import useAuthStore from '@/store/AuthStore';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

let ioCallback: IntersectionObserverCallback | null = null;
vi.stubGlobal(
  'IntersectionObserver',
  class {
    constructor(callback: IntersectionObserverCallback) {
      ioCallback = callback;
    }
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

vi.mock('@/places/mainPhotos', () => ({
  requestMainPhotos: vi.fn(),
  mainPhotoOf: vi.fn(() => null),
}));

vi.mock('@/components/AdminPlaceList.vue', () => ({
  default: { name: 'AdminPlaceList', template: '<div class="queue-stub" />' },
}));

vi.mock('@/places/overlapReview', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/places/overlapReview')>();
  return { ...actual, loadOverlapNotes: vi.fn() };
});

vi.mock('@/places/boundaryReview', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/places/boundaryReview')>();
  return { ...actual, loadBoundaryNotes: vi.fn() };
});

vi.mock('@/places/images', () => ({
  loadSuggestedCounts: vi.fn(),
}));

vi.mock('@/places/api', () => ({
  loadWithdrawnPlaceIds: vi.fn(async () => ({ status: 'ok', ids: [] })),
  loadDesignationIds: vi.fn(async () => ({ status: 'ok', ids: [] })),
  loadPilotPlaceWindow: vi.fn(),
  loadPlaceSearchWindow: vi.fn(),
  loadPilotPlaceWindowCount: vi.fn(),
  loadDesignationChoices: vi.fn(async () => ({
    status: 'ok',
    designations: [],
  })),
  loadEcoregionNames: vi.fn(async () => ({ status: 'ok', ecoregions: [] })),
  loadPilotPlaceFilterStats: vi.fn(),
  loadPilotPlaceRank: vi.fn(),
  loadPlaceRelease: vi.fn(),
  loadKeptPlaceIds: vi.fn(async () => ({ status: 'ok', ids: [] })),
  PLACE_LIST_LIMIT: 50,
  PLACE_TYPE: 'conservation_area',
}));

const places = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    name: 'Addo Elephant National Park',
    designation: 'National Park',
    iso3: 'ZAF',
    area_km2: 1538.284,
    cropland_percent: 0.7,
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    name: 'Kruger National Park',
    designation: 'National Park',
    iso3: 'ZAF',
    area_km2: 19485.2,
    cropland_percent: 0.06,
  },
];

const sizeFull: [number, number] = [1538.284, 19485.2];

const heritage = {
  id: '44444444-4444-4444-4444-444444444444',
  name: 'Kruger to Canyons',
  designation: 'UNESCO-MAB Biosphere Reserve',
  iso3: 'ZAF',
  area_km2: 26000,
  cropland_percent: null,
  place_type_id: 'biosphere_reserve',
};
const ecoregion = {
  id: '55555555-5555-5555-5555-555555555555',
  name: 'Zambezian and Mopane woodlands',
  designation: null,
  iso3: null,
  area_km2: 470000,
  cropland_percent: null,
  place_type_id: 'ecoregion',
};
const missingPlace = {
  id: '33333333-3333-3333-3333-333333333333',
  name: 'A small reserve',
  designation: 'Nature Reserve',
  iso3: 'ZAF',
  area_km2: 12,
  cropland_percent: 2,
};

const drawn = {
  status: 'ok' as const,
  releaseMonth: '2026-10-01',
};

const stats = {
  status: 'ok' as const,
  stats: {
    placeCount: 2,
    sizeFull,
    sizeBins: new Array(40).fill(0),
    croplandBins: new Array(40).fill(0),
    intactBins: new Array(40).fill(0),
  },
};

/**
 * Mount the places panel with a fresh store.
 * @param onPage - Attach to the page, so menus in a portal can be found.
 * @returns The mounted panel.
 */
function mountPlaces(onPage = false) {
  return mount(PlacesBarComponent, {
    global: { plugins: [createPinia()] },
    attachTo: onPage ? document.body : undefined,
  });
}

/**
 * A place-type button by its label.
 * @param wrapper - The mounted panel.
 * @param label - The button text.
 * @returns The button.
 */
function typeButton(wrapper: ReturnType<typeof mountPlaces>, label: string) {
  const button = wrapper
    .findAll('button.place-type')
    .find(item => item.text() === label);
  if (!button) throw new Error(`Missing ${label}`);
  return button;
}

describe('Places panel', () => {
  beforeEach(() => {
    ioCallback = null;
    vi.clearAllMocks();
    vi.mocked(loadPilotPlaceFilterStats).mockResolvedValue(stats);
    vi.mocked(loadPilotPlaceRank).mockResolvedValue({
      status: 'ok',
      rank: null,
    });
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => {
      const prefix = query.search.trim().toLocaleLowerCase();
      let list = places;
      if (prefix) {
        list = query.searchPrefix
          ? places.filter(place =>
              place.name.toLocaleLowerCase().startsWith(prefix)
            )
          : places.filter(place =>
              place.name.toLocaleLowerCase().includes(prefix)
            );
      }
      list = filterPlaces(
        list,
        {
          kept: [query.sizeMin ?? sizeFull[0], query.sizeMax ?? sizeFull[1]],
          full: sizeFull,
        },
        { kept: [query.cropMin, query.cropMax], full: CROPLAND_FULL }
      );
      if (query.extent) {
        list = list.filter(place => place.id === places[1].id);
      }
      list = sortPlaces(list, query.sort);
      return { status: 'ok', places: list, total: list.length };
    });
    vi.mocked(loadPlaceRelease).mockResolvedValue(drawn);
    vi.mocked(loadPlaceSearchWindow).mockImplementation(async query => {
      const prefix = query.search.trim().toLocaleLowerCase();
      const list = [
        ...places.map(place => ({
          ...place,
          place_type_id: 'conservation_area',
        })),
        heritage,
      ].filter(place => place.name.toLocaleLowerCase().startsWith(prefix));
      return { status: 'ok', places: list, total: list.length };
    });
  });

  it('lists an admin list opened from the Profile panel, and closes it for a type or a search', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    await flushPromises();
    const auth = useAuthStore(pinia);
    const store = usePlacesStore(pinia);
    auth.isAdmin = true;
    await flushPromises();

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    store.adminList = 'attention';
    await flushPromises();
    expect(wrapper.find('.queue-stub').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Addo Elephant National Park');

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(store.adminList).toBeNull();
    expect(wrapper.find('.queue-stub').exists()).toBe(false);

    store.adminList = 'attention';
    await flushPromises();
    await wrapper.get('input[type="search"]').setValue('Kru');
    await flushPromises();
    expect(store.adminList).toBeNull();

    store.adminList = 'attention';
    await flushPromises();
    const search = wrapper.get<HTMLInputElement>('input[type="search"]');
    expect(search.element.value).toBe('');
    auth.isAdmin = false;
    await flushPromises();
    expect(store.adminList).toBeNull();
    expect(wrapper.find('.queue-stub').exists()).toBe(false);
  });

  it('lists the places with photo suggestions, with their counts, for an admin in Edit mode', async () => {
    const pinia = createPinia();
    const auth = useAuthStore(pinia);
    const store = usePlacesStore(pinia);
    auth.isAdmin = true;
    auth.editMode = true;
    let counts: Record<string, number> = {
      [places[0].id]: 2,
      [places[1].id]: 1,
    };
    vi.mocked(loadSuggestedCounts).mockImplementation(async () => ({
      status: 'ok',
      counts: { ...counts },
    }));
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => {
      const list = query.photoSuggestions
        ? places.map(place => ({
            ...place,
            place_type_id: 'conservation_area',
          }))
        : [];
      return { status: 'ok', places: list, total: list.length };
    });
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    await flushPromises();
    expect(wrapper.find('.place-result').exists()).toBe(false);

    store.applyFilter({ size: [null, null], ecoregions: [], photos: true });
    await flushPromises();
    // With no type on, every type with a button is listed.
    const query = vi.mocked(loadPilotPlaceWindow).mock.calls.at(-1)![0];
    expect(query.photoSuggestions).toBe(true);
    expect(query.placeTypes).toEqual(
      expect.arrayContaining([
        'conservation_area',
        'ecoregion',
        'world_heritage_site',
      ])
    );
    const cards = wrapper.findAll('.place-result');
    expect(cards.map(card => card.find('.place-card-note').text())).toEqual([
      '2 suggested',
      '1 suggested',
    ]);
    expect(store.photoListIds).toEqual([places[0].id, places[1].id]);

    await cards[1].trigger('click');
    await flushPromises();
    expect(store.selectedId).toBe(places[1].id);
    expect(store.profileTab).toBe('photos');
    expect(store.listTypes).toEqual([]);

    // The last suggestion of the open place is reviewed: it leaves the list and stays open.
    counts = { [places[0].id]: 2 };
    store.photoCountsVersion += 1;
    await flushPromises();
    expect(wrapper.findAll('.place-result')).toHaveLength(1);
    expect(store.selectedId).toBe(places[1].id);

    auth.editMode = false;
    await flushPromises();
    expect(store.photoSuggestions).toBe(false);
    expect(wrapper.find('.place-card-note').exists()).toBe(false);
  });

  it('lists the places in a boundary review view, with their notes, for an admin in Edit mode', async () => {
    const pinia = createPinia();
    const auth = useAuthStore(pinia);
    const store = usePlacesStore(pinia);
    auth.isAdmin = true;
    auth.editMode = true;
    let notes: Record<string, BoundaryNote> = {
      [places[0].id]: {
        qcStatus: 'flagged',
        eligibility: 'pending',
        note: null,
        warnings: ['small_components', 'vertex_count'],
        vertexCount: 412000,
        vertexCap: 100000,
      },
      [places[1].id]: {
        qcStatus: 'passed',
        eligibility: 'pending',
        note: null,
        warnings: [],
        vertexCount: 7239,
        vertexCap: 100000,
      },
    };
    vi.mocked(loadBoundaryNotes).mockImplementation(async () => ({
      status: 'ok',
      notes: { ...notes },
    }));
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => {
      const list = query.boundaryReview
        ? places.map(place => ({
            ...place,
            place_type_id: 'conservation_area',
          }))
        : [];
      return { status: 'ok', places: list, total: list.length };
    });
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    await flushPromises();

    store.applyFilter({
      size: [null, null],
      ecoregions: [],
      photos: false,
      review: 'to_review',
    });
    await flushPromises();
    const query = vi.mocked(loadPilotPlaceWindow).mock.calls.at(-1)![0];
    expect(query.boundaryReview).toBe('to_review');
    expect(query.placeTypes).toEqual(
      expect.arrayContaining(['conservation_area', 'ecoregion'])
    );
    const cards = wrapper.findAll('.place-result');
    expect(cards.map(card => card.find('.place-card-note').text())).toEqual([
      'Many tiny pieces · 412,000 points',
      '7,239 points',
    ]);

    await cards[0].trigger('click');
    await flushPromises();
    expect(store.selectedId).toBe(places[0].id);
    expect(store.profileTab).toBe('status');

    // The open place gets a verdict: it leaves the list and stays open.
    notes = {
      ...notes,
      [places[0].id]: {
        ...notes[places[0].id],
        qcStatus: 'accepted',
        eligibility: 'eligible',
      },
    };
    store.adminListVersion += 1;
    await flushPromises();
    expect(wrapper.findAll('.place-result')).toHaveLength(1);
    expect(store.selectedId).toBe(places[0].id);

    auth.editMode = false;
    await flushPromises();
    expect(store.boundaryReview).toBeNull();
  });

  it('lists the places with proposed links of a kind, with their notes, for an admin in Edit mode', async () => {
    const pinia = createPinia();
    const auth = useAuthStore(pinia);
    const store = usePlacesStore(pinia);
    auth.isAdmin = true;
    auth.editMode = true;
    let notes: Record<string, OverlapNote> = {
      [places[0].id]: { count: 3, otherName: 'Sabi Sand', share: 0.62 },
      [places[1].id]: { count: 1, otherName: null, share: null },
    };
    vi.mocked(loadOverlapNotes).mockImplementation(async () => ({
      status: 'ok',
      notes: { ...notes },
    }));
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => {
      const list = query.overlapReview
        ? places.map(place => ({
            ...place,
            place_type_id: 'conservation_area',
          }))
        : [];
      return { status: 'ok', places: list, total: list.length };
    });
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    await flushPromises();

    store.applyFilter({
      size: [null, null],
      ecoregions: [],
      photos: false,
      review: null,
      links: 'overlaps',
    });
    await flushPromises();
    const query = vi.mocked(loadPilotPlaceWindow).mock.calls.at(-1)![0];
    expect(query.overlapReview).toBe('overlaps');
    expect(loadOverlapNotes).toHaveBeenCalledWith(
      expect.arrayContaining([places[0].id]),
      'overlaps'
    );
    const cards = wrapper.findAll('.place-result');
    expect(cards.map(card => card.find('.place-card-note').text())).toEqual([
      '3 proposed links · 62.0% inside Sabi Sand',
      '1 proposed link',
    ]);

    await cards[0].trigger('click');
    await flushPromises();
    expect(store.selectedId).toBe(places[0].id);
    expect(store.profileTab).toBe('related');

    // The other place's last link is decided: it leaves the list.
    notes = { [places[0].id]: notes[places[0].id] };
    store.adminListVersion += 1;
    await flushPromises();
    expect(wrapper.findAll('.place-result')).toHaveLength(1);
    expect(store.selectedId).toBe(places[0].id);

    auth.editMode = false;
    await flushPromises();
    expect(store.overlapReview).toBeNull();
  });

  it('shows the main photograph on a card that has one', async () => {
    vi.mocked(mainPhotoOf).mockImplementation(id =>
      id === places[1].id ? 'https://example.test/kruger.jpg' : null
    );
    const wrapper = mountPlaces();
    await flushPromises();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(requestMainPhotos).toHaveBeenCalledWith(
      expect.arrayContaining([places[1].id])
    );
    const card = wrapper
      .findAll('[data-place-id]')
      .find(item => item.attributes('data-place-id') === places[1].id);
    expect(card?.get('img.place-thumb-image').attributes('src')).toBe(
      'https://example.test/kruger.jpg'
    );
    const others = wrapper.findAll('img.place-thumb-image');
    expect(others).toHaveLength(1);
    vi.mocked(mainPhotoOf).mockImplementation(() => null);
  });

  it('shows results and boundaries only after a place type is selected', async () => {
    const wrapper = mountPlaces();
    await flushPromises();

    expect(wrapper.text()).not.toContain('Addo Elephant National Park');
    const areas = typeButton(wrapper, 'Conservation areas');
    expect(areas.attributes('aria-pressed')).toBe('false');
    expect(loadPlaceRelease).not.toHaveBeenCalled();

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Addo Elephant National Park');
    expect(wrapper.text()).toContain('Kruger National Park');
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
    expect(loadPilotPlaceWindow).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'size-desc' as PlaceSort, extent: null }),
      expect.any(AbortSignal)
    );

    await wrapper.get('input[aria-label="Search places"]').setValue('kruger');
    await flushPromises();
    expect(wrapper.text()).toContain('Kruger National Park');
    expect(wrapper.text()).not.toContain('Addo Elephant National Park');

    await wrapper.get('input[aria-label="Search places"]').setValue('');
    await flushPromises();
    expect(wrapper.text()).toContain('Addo Elephant National Park');

    const place = wrapper.get('button.place-result');
    expect(place.text()).toContain('South Africa');
    expect(place.text()).toContain('19,485 km²');
    await place.trigger('click');
    expect(place.attributes('aria-current')).toBe('true');
    await place.trigger('click');
    expect(place.attributes('aria-current')).toBeUndefined();

    await wrapper.get('input[aria-label="Search places"]').setValue('zzz');
    await flushPromises();
    expect(wrapper.text()).toContain('No places match.');
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);

    await typeButton(wrapper, 'Countries').trigger('click');
    expect(wrapper.text()).toContain(
      'Well, this is awkward. We have nothing to show.'
    );
    expect(wrapper.text()).not.toContain('Kruger National Park');
    expect(wrapper.find('.places-frame').classes()).not.toContain('has-detail');
    expect(typeButton(wrapper, 'Countries').classes()).toContain('is-on');
    expect(typeButton(wrapper, 'Conservation areas').classes()).not.toContain(
      'is-on'
    );

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('No places match.');
    expect(loadPilotPlaceWindow).toHaveBeenCalled();
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    expect(wrapper.text()).toContain('No places match.');
    expect(wrapper.text()).not.toContain('Kruger National Park');
    expect(typeButton(wrapper, 'Conservation areas').classes()).not.toContain(
      'is-on'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('adds recognition buttons with More… and keeps the size filter', async () => {
    const wrapper = mountPlaces();
    const store = usePlacesStore();
    await flushPromises();

    const labels = () =>
      wrapper.findAll('.places-types button').map(button => button.text());
    expect(labels()).toEqual([
      'Conservation areas',
      'Ecoregions',
      'Countries',
      'More…',
    ]);

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual(['conservation_area']);
    store.applyFilter({ size: [2000, null] });
    await flushPromises();

    await wrapper.get('.place-type-more').trigger('click');
    expect(labels()).toEqual([
      'Conservation areas',
      'Ecoregions',
      'Countries',
      'World Heritage',
      'Ramsar',
      'UNESCO-MAB',
      'Less',
    ]);
    expect(wrapper.get('.place-type-more').classes()).not.toContain(
      'map-control'
    );
    // More… only shows the buttons; Conservation areas stays listed
    expect(store.listTypes).toEqual(['conservation_area']);

    // A second type joins the first, in one list
    vi.mocked(loadPilotPlaceWindow).mockClear();
    await typeButton(wrapper, 'Ramsar').trigger('click');
    await flushPromises();
    expect(store.visible).toBe(true);
    expect(store.listTypes).toEqual(['conservation_area', 'ramsar_site']);
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
    expect(typeButton(wrapper, 'Ramsar').classes()).toContain('is-on');
    expect(store.sizeOnly).toBe(true);
    // The size filter stays
    expect(store.sizeKept).toEqual([2000, null]);
    expect(loadPilotPlaceFilterStats).toHaveBeenLastCalledWith(
      ['conservation_area', 'ramsar_site'],
      { ecoregionIds: [], countries: [], designations: [] }
    );
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        placeTypes: ['conservation_area', 'ramsar_site'],
        sizeMin: 2000,
        cropMin: 0,
        cropMax: 100,
      }),
      expect.any(AbortSignal)
    );

    // Clicking a type that is on turns only that one off
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual(['ramsar_site']);
    expect(store.sizeKept).toEqual([2000, null]);

    await typeButton(wrapper, 'UNESCO-MAB').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual(['ramsar_site', 'biosphere_reserve']);

    // Ecoregions joins the other types, in one list, and draws with them
    await typeButton(wrapper, 'Ecoregions').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual([
      'ecoregion',
      'ramsar_site',
      'biosphere_reserve',
    ]);
    expect(store.visible).toBe(true);
    expect(store.sizeOnly).toBe(true);
    expect(store.sizeKept).toEqual([2000, null]);
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        placeTypes: ['ecoregion', 'ramsar_site', 'biosphere_reserve'],
        sizeMin: 2000,
        cropMin: 0,
        cropMax: 100,
      }),
      expect.any(AbortSignal)
    );
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual([
      'conservation_area',
      'ecoregion',
      'ramsar_site',
      'biosphere_reserve',
    ]);

    // Countries is on alone, and turns the others off
    await typeButton(wrapper, 'Countries').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual([]);
    expect(store.visible).toBe(false);
    expect(typeButton(wrapper, 'Ecoregions').classes()).not.toContain('is-on');
    await typeButton(wrapper, 'UNESCO-MAB').trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual(['biosphere_reserve']);
    expect(typeButton(wrapper, 'Countries').classes()).not.toContain('is-on');

    // Less hides the buttons and clears the selected recognition types
    await wrapper.get('.place-type-more').trigger('click');
    await flushPromises();
    expect(labels()).toEqual([
      'Conservation areas',
      'Ecoregions',
      'Countries',
      'More…',
    ]);
    expect(store.listTypes).toEqual([]);
    expect(store.visible).toBe(false);
  });

  it('offers the Intact sorts but no cropland sorts for a recognition list', async () => {
    const wrapper = mountPlaces(true);
    await flushPromises();
    await wrapper.get('.place-type-more').trigger('click');
    await typeButton(wrapper, 'World Heritage').trigger('click');
    await flushPromises();

    await wrapper.get('button[aria-label^="Sort places"]').trigger('click');
    await flushPromises();
    const options = [
      ...document.body.querySelectorAll('.places-sort-option'),
    ].map(option => option.textContent?.trim());
    expect(options).toEqual([
      'Name',
      'Size, largest first',
      'Size, smallest first',
      'Intact %, highest first',
      'Intact %, lowest first',
    ]);
    wrapper.unmount();
  });

  it('shows a place outside South Africa by its English country name', async () => {
    vi.mocked(loadPilotPlaceWindow).mockResolvedValue({
      status: 'ok',
      places: [
        {
          id: '44444444-4444-4444-4444-444444444444',
          name: 'Serengeti National Park',
          designation: 'National Park',
          iso3: 'TZA',
          area_km2: 14763,
          cropland_percent: null,
        },
      ],
      total: 1,
    });

    const wrapper = mountPlaces();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    const place = wrapper.get('button.place-result');
    expect(place.text()).toContain('Serengeti National Park');
    expect(place.text()).toContain('Tanzania');
    expect(place.text()).not.toContain('TZA');
  });

  it('caps the list at 50, largest first, with the matching total', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      id: `${String(index + 1).padStart(8, '0')}-1111-1111-1111-111111111111`,
      name: `Park ${String(index + 1).padStart(2, '0')}`,
      designation: 'National Park',
      iso3: 'ZAF',
      area_km2: 1000 - index,
      cropland_percent: 1,
    }));
    vi.mocked(loadPilotPlaceFilterStats).mockResolvedValue({
      status: 'ok',
      stats: {
        placeCount: 941,
        sizeFull: [10, 20000],
        sizeBins: new Array(40).fill(0),
        croplandBins: new Array(40).fill(0),
        intactBins: new Array(40).fill(0),
      },
    });
    vi.mocked(loadPilotPlaceWindow).mockResolvedValue({
      status: 'ok',
      places: many.slice(0, 50),
      total: 941,
    });

    const wrapper = mountPlaces();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    expect(wrapper.findAll('button.place-result')).toHaveLength(50);
    expect(wrapper.get('.places-count').text()).toBe('50 of 941 places');
    expect(
      wrapper.findAll('.place-thumb-number').map(item => item.text())
    ).toEqual(Array.from({ length: 50 }, (_, index) => String(index + 1)));
    expect(wrapper.get('.place-card-name').text()).toBe('Park 01');
    expect(loadPilotPlaceWindow).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'size-desc' as PlaceSort }),
      expect.any(AbortSignal)
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('loads the next 50 when the end of the list is reached', async () => {
    const many = Array.from({ length: 60 }, (_, index) => ({
      id: `${String(index + 1).padStart(8, '0')}-1111-1111-1111-111111111111`,
      name: `Park ${String(index + 1).padStart(2, '0')}`,
      designation: 'National Park',
      iso3: 'ZAF',
      area_km2: 1000 - index,
      cropland_percent: 1,
    }));
    vi.mocked(loadPilotPlaceFilterStats).mockResolvedValue({
      status: 'ok',
      stats: {
        placeCount: 60,
        sizeFull: [10, 20000],
        sizeBins: new Array(40).fill(0),
        croplandBins: new Array(40).fill(0),
        intactBins: new Array(40).fill(0),
      },
    });
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => {
      const offset = query.offset ?? 0;
      return {
        status: 'ok',
        places: many.slice(offset, offset + 50),
        total: 60,
      };
    });

    const wrapper = mountPlaces();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    expect(wrapper.findAll('button.place-result')).toHaveLength(50);
    expect(wrapper.get('.places-count').text()).toBe('50 of 60 places');
    expect(ioCallback).not.toBeNull();

    ioCallback?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver
    );
    await flushPromises();

    expect(wrapper.findAll('button.place-result')).toHaveLength(60);
    expect(wrapper.get('.places-count').text()).toBe('60 places');
    expect(wrapper.findAll('.place-thumb-number').at(-1)?.text()).toBe('60');
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 50 }),
      expect.any(AbortSignal)
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('drops an area made an additional designation, but not from a search', async () => {
    const wrapper = mountPlaces(true);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    const store = usePlacesStore();
    const names = () =>
      wrapper.findAll('.place-card-name').map(item => item.text());

    await wrapper.get('input[type="search"]').setValue('park');
    await flushPromises();
    store.designationIds = [places[0].id];
    await flushPromises();
    expect(names()).toHaveLength(2);
    // It stays in a search, and its card says why it is not on the map
    expect(
      wrapper.findAll('.place-card-note').map(item => item.text())
    ).toEqual(['Additional designation']);

    await wrapper.get('input[type="search"]').setValue('');
    await flushPromises();
    store.designationIds = [places[0].id, places[1].id];
    await flushPromises();
    expect(names()).toHaveLength(0);
    // Management units again: the list is read again
    store.designationIds = [];
    await flushPromises();
    expect(names()).toHaveLength(2);
    store.designationIds = [places[1].id];
    await flushPromises();
    expect(names()).toEqual(['Addo Elephant National Park']);
    expect(wrapper.get('.places-count').text()).toBe('1 place');
  });

  it('lists by country and designation, and keeps the additional designations', async () => {
    const wrapper = mountPlaces();
    const store = usePlacesStore();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    store.applyFilter({ countries: ['ZAF'], designations: ['National Park'] });
    await flushPromises();
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        countries: ['ZAF'],
        designations: ['National Park'],
      }),
      expect.any(AbortSignal)
    );
    expect(loadPilotPlaceFilterStats).toHaveBeenLastCalledWith(
      ['conservation_area'],
      {
        ecoregionIds: [],
        countries: ['ZAF'],
        designations: ['National Park'],
      }
    );

    // Found by its designation, so it stays, and its card says what it is
    store.designationIds = [places[0].id];
    await flushPromises();
    expect(wrapper.findAll('.place-card-name')).toHaveLength(2);
    expect(
      wrapper.findAll('.place-card-note').map(item => item.text())
    ).toEqual(['Additional designation']);
  });

  it('sorts and filters the conservation areas', async () => {
    const wrapper = mountPlaces(true);
    const page = new DOMWrapper(document.body);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    const names = () =>
      wrapper.findAll('.place-card-name').map(item => item.text());

    expect(names()).toEqual([
      'Kruger National Park',
      'Addo Elephant National Park',
    ]);
    expect(wrapper.get('.places-count').text()).toBe('2 places');

    expect(
      wrapper.findAll('.place-thumb-number').map(item => item.text())
    ).toEqual(['1', '2']);

    /**
     * Open the sort menu and choose an order.
     * @param label - The order's label.
     */
    async function sortBy(label: string) {
      await wrapper.get('button[aria-label^="Sort places"]').trigger('click');
      await flushPromises();
      const option = page
        .findAll('[role="radio"]')
        .find(item => item.text() === label);
      if (!option) throw new Error(`Missing ${label}`);
      await option.trigger('click');
      await flushPromises();
    }

    await sortBy('Name');
    expect(names()).toEqual([
      'Addo Elephant National Park',
      'Kruger National Park',
    ]);
    expect(page.find('[role="radio"]').exists()).toBe(false);
    await sortBy('Cropland %, highest first');
    expect(names()).toEqual([
      'Addo Elephant National Park',
      'Kruger National Park',
    ]);

    const search = wrapper.get('input[aria-label="Search places"]');
    await search.setValue('kruger');
    await flushPromises();
    expect(names()).toEqual(['Kruger National Park']);
    expect(wrapper.get('.place-thumb-number').text()).toBe('1');
    expect(wrapper.get('.places-count').text()).toBe('1 place');
    await search.setValue('');
    await flushPromises();

    const store = usePlacesStore();
    expect(store.tileFilter).toBeNull();
    store.applyFilter({ size: [19000, null] });
    await flushPromises();
    expect(names()).toEqual(['Kruger National Park']);
    expect(wrapper.get('.places-count').text()).toBe('1 place');
    expect(store.tileFilter).toEqual([
      'all',
      ['>=', ['to-number', ['get', 'area_km2'], -1], 19000],
    ]);
    expect(wrapper.get('button.places-filter-toggle').classes()).toContain(
      'is-on'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('limits the list to the map view while In view is on, from the start', async () => {
    const wrapper = mountPlaces();
    const store = usePlacesStore();
    store.viewBounds = [20, -30, 40, -20];
    await flushPromises();
    // On before a type is chosen
    expect(store.listInView).toBe(true);

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    const names = () =>
      wrapper.findAll('.place-card-name').map(item => item.text());
    expect(names()).toEqual(['Kruger National Park']);
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({ extent: [20, -30, 40, -20] }),
      expect.any(AbortSignal)
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);

    store.viewBounds = [21, -29, 39, -21];
    await flushPromises();
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({ extent: [21, -29, 39, -21] }),
      expect.any(AbortSignal)
    );

    // The Filter window turns it off
    store.listInView = false;
    await flushPromises();
    expect(names()).toEqual([
      'Kruger National Park',
      'Addo Elephant National Park',
    ]);
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({ extent: null }),
      expect.any(AbortSignal)
    );

    // Clearing the list turns it back on
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    expect(store.listInView).toBe(true);
  });

  it('shows the tools before a type, and Filter counts every place with the type buttons', async () => {
    vi.mocked(loadPilotPlaceWindowCount).mockResolvedValue({
      status: 'ok',
      total: 2,
    });
    const wrapper = mountPlaces(true);
    const store = usePlacesStore();
    await flushPromises();

    const tools = wrapper.findAll('.places-tool').map(tool => tool.text());
    expect(tools).toEqual(['Sort', 'Filter', 'In view']);
    expect(wrapper.find('.places-count').exists()).toBe(false);
    expect(store.listInView).toBe(true);

    // Opening Filter turns In view off, so it counts every place
    await wrapper.get('button.places-filter-toggle').trigger('click');
    await flushPromises();
    expect(store.listInView).toBe(false);
    const dialog = wrapper.findComponent({ name: 'PlacesFilterDialog' });
    const everyType = [
      'conservation_area',
      'ecoregion',
      'world_heritage_site',
      'ramsar_site',
      'biosphere_reserve',
    ];
    expect(dialog.props('countTypes')).toEqual(everyType);
    expect(loadPilotPlaceFilterStats).toHaveBeenLastCalledWith(everyType, {
      ecoregionIds: [],
      countries: [],
      designations: [],
    });

    // The window repeats the type buttons, and they act on the panel
    const inWindow = new DOMWrapper(document.body)
      .findAll('.filter-dialog .place-type')
      .find(button => button.text() === 'Conservation areas');
    expect(inWindow).toBeDefined();
    await inWindow!.trigger('click');
    await flushPromises();
    expect(store.listTypes).toEqual(['conservation_area']);
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
    expect(dialog.props('countTypes')).toEqual(['conservation_area']);
    expect(loadPilotPlaceFilterStats).toHaveBeenLastCalledWith(
      ['conservation_area'],
      { ecoregionIds: [], countries: [], designations: [] }
    );
    wrapper.unmount();
  });

  it('lists places that start with the search when no type is selected', async () => {
    const wrapper = mountPlaces();
    await wrapper.get('input[aria-label="Search places"]').setValue('kru');
    await flushPromises();

    expect(wrapper.text()).toContain('Kruger National Park');
    expect(wrapper.text()).not.toContain('Addo Elephant National Park');
    // Every type is searched, and each card shows its designation
    const cards = wrapper.findAll('button.place-result');
    expect(cards.map(card => card.get('.place-card-type').text())).toEqual([
      'National Park',
      'UNESCO-MAB Biosphere Reserve',
    ]);
    expect(cards.map(card => card.get('.place-card-country').text())).toEqual([
      'South Africa',
      'South Africa',
    ]);
    expect(typeButton(wrapper, 'Conservation areas').classes()).not.toContain(
      'is-on'
    );
    expect(loadPlaceRelease).not.toHaveBeenCalled();
    expect(loadPilotPlaceWindow).not.toHaveBeenCalled();
    expect(loadPlaceSearchWindow).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'kru', searchPrefix: true }),
      expect.any(AbortSignal)
    );

    await wrapper.get('input[aria-label="Search places"]').setValue('park');
    await flushPromises();
    expect(wrapper.text()).toContain('No places match.');
    expect(wrapper.text()).not.toContain('Kruger National Park');
  });

  it('marks a place chosen on the map in the list', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    store.selectPlace(places[1].id);
    await wrapper.vm.$nextTick();

    const kruger = wrapper.get(`[data-place-id="${places[1].id}"] button`);
    expect(kruger.attributes('aria-current')).toBe('true');
    expect(wrapper.find('.places-frame').classes()).toContain('has-detail');
    store.selectPlace(places[1].id);
    await wrapper.vm.$nextTick();

    expect(wrapper.find('.places-frame').classes()).not.toContain('has-detail');
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('opens a map-chosen place that is not in the window', async () => {
    vi.mocked(loadPilotPlaceWindow).mockResolvedValue({
      status: 'ok',
      places: [places[1]],
      total: 941,
    });
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    store.selectPlace(missingPlace.id, 'map');
    await flushPromises();

    expect(wrapper.find('.places-frame').classes()).toContain('has-detail');
    expect(wrapper.text()).toContain('Kruger National Park');
    expect(wrapper.text()).not.toContain('A small reserve');
    expect(wrapper.get('.places-count').text()).toBe('1 of 941 places');
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
    expect(loadPilotPlaceWindow).toHaveBeenCalledTimes(1);
  });

  it('loads the rows around a map-chosen place and keeps its rank', async () => {
    vi.mocked(loadPilotPlaceWindow).mockImplementation(async query => ({
      status: 'ok',
      places: query.offset ? [missingPlace, places[1]] : [places[0]],
      total: 941,
    }));
    vi.mocked(loadPilotPlaceRank).mockResolvedValue({
      status: 'ok',
      rank: 120,
    });
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    store.selectPlace(missingPlace.id, 'map');
    await flushPromises();

    expect(loadPilotPlaceRank).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'size-desc' }),
      missingPlace.id,
      expect.any(AbortSignal)
    );
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 95 }),
      expect.any(AbortSignal)
    );
    const numbers = wrapper
      .findAll('.place-thumb-number')
      .map(item => item.text());
    expect(numbers).toEqual(['96', '97']);
    expect(wrapper.text()).toContain('A small reserve');
  });

  it('draws the boundaries when a searched place is chosen', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await wrapper.get('input[aria-label="Search places"]').setValue('kruger');
    await flushPromises();
    expect(store.visible).toBe(false);

    await wrapper.get('button.place-result').trigger('click');
    await flushPromises();

    expect(store.selectedId).not.toBeNull();
    expect(store.visible).toBe(true);
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
  });

  it('turns on a recognition type when a searched recognition is chosen', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await wrapper
      .get('input[aria-label="Search places"]')
      .setValue('kruger to');
    await flushPromises();

    await wrapper.get('button.place-result').trigger('click');
    await flushPromises();
    expect(store.selectedId).toBe(heritage.id);
    expect(store.visible).toBe(true);
    expect(store.listTypes).toEqual(['biosphere_reserve']);
    expect(typeButton(wrapper, 'UNESCO-MAB').classes()).toContain('is-on');
  });

  it('turns on Ecoregions when a searched ecoregion is chosen', async () => {
    vi.mocked(loadPlaceSearchWindow).mockResolvedValueOnce({
      status: 'ok',
      places: [{ ...ecoregion }],
      total: 1,
    });
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await wrapper.get('input[aria-label="Search places"]').setValue('zam');
    await flushPromises();

    const card = wrapper.get('button.place-result');
    expect(card.text()).toContain('Ecoregion');
    await card.trigger('click');
    await flushPromises();
    expect(store.selectedId).toBe(ecoregion.id);
    expect(store.visible).toBe(true);
    expect(store.listTypes).toEqual(['ecoregion']);
    expect(typeButton(wrapper, 'Ecoregions').classes()).toContain('is-on');
  });

  it('outlines a place on the map while its card is hovered', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    const card = wrapper.get('button.place-result');
    await card.trigger('mouseenter');
    expect(store.hoveredId).toBe(places[1].id);
    await card.trigger('mouseleave');
    expect(store.hoveredId).toBeNull();
  });

  it('keeps the search and the place type when the profile closes', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    await wrapper.get('input[aria-label="Search places"]').setValue('kruger');
    await flushPromises();
    await wrapper.get('button.place-result').trigger('click');
    expect(wrapper.find('.places-frame').classes()).toContain('has-detail');

    usePlacesStore(pinia).clearSelection();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.places-frame').classes()).not.toContain('has-detail');
    expect(
      wrapper.get('input[aria-label="Search places"]').element
    ).toHaveProperty('value', 'kruger');
    expect(typeButton(wrapper, 'Conservation areas').classes()).toContain(
      'is-on'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('scrolls a place chosen on the map to the top of the list', async () => {
    const pinia = createPinia();
    const wrapper = mount(PlacesBarComponent, {
      global: { plugins: [pinia] },
    });
    const store = usePlacesStore(pinia);
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    vi.mocked(loadPilotPlaceRank).mockResolvedValue({
      status: 'ok',
      rank: 1,
    });

    const box = (top: number): DOMRect =>
      ({
        top,
        left: 0,
        right: 0,
        bottom: top,
        width: 0,
        height: 0,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
    const rects = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (
          this.classList.contains('places-list') ||
          this.classList.contains('places-results')
        ) {
          return box(100);
        }
        if (this.dataset.placeId === places[1].id) return box(340);
        return box(0);
      });

    store.selectPlace(places[1].id, 'map');
    await flushPromises();

    const list = wrapper.get('.places-list').element as HTMLElement;
    const scroller =
      getComputedStyle(list).overflowY === 'visible'
        ? (list.closest('.places-results') as HTMLElement)
        : list;
    expect(scroller.scrollTop).toBe(240);
    expect(wrapper.text()).toContain('Kruger National Park');
    rects.mockRestore();
  });

  it('says the place store is not configured after Conservation areas is selected', async () => {
    vi.mocked(loadPilotPlaceWindow).mockResolvedValue({
      status: 'unconfigured',
    });
    vi.mocked(loadPilotPlaceFilterStats).mockResolvedValue({
      status: 'unconfigured',
    });
    vi.mocked(loadPlaceRelease).mockResolvedValue({ status: 'unconfigured' });

    const wrapper = mountPlaces();
    await flushPromises();
    expect(wrapper.text()).not.toContain('The place store is not configured.');

    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('The place store is not configured.');
    expect(wrapper.text()).not.toContain(
      'Well, this is awkward. We have nothing to show.'
    );
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('says the places could not be loaded', async () => {
    vi.mocked(loadPilotPlaceWindow).mockResolvedValue({ status: 'error' });

    const wrapper = mountPlaces();
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('The places could not be loaded.');
    expect(loadPlaceRelease).toHaveBeenCalledTimes(1);
  });

  it('lists by the chosen ecoregions, kept across types but not while Ecoregions is on', async () => {
    const wrapper = mountPlaces();
    const store = usePlacesStore();
    const savanna = { id: 'e1', name: 'Zambezian mopane woodlands' };
    await typeButton(wrapper, 'Conservation areas').trigger('click');
    await flushPromises();
    store.applyFilter({ size: [null, null], ecoregions: [savanna] });
    await flushPromises();
    expect(store.filtering).toBe(true);
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        placeTypes: ['conservation_area'],
        ecoregionIds: ['e1'],
      }),
      expect.any(AbortSignal)
    );
    expect(loadPilotPlaceFilterStats).toHaveBeenLastCalledWith(
      ['conservation_area'],
      { ecoregionIds: ['e1'], countries: [], designations: [] }
    );

    await wrapper.get('.place-type-more').trigger('click');
    await typeButton(wrapper, 'Ramsar').trigger('click');
    await flushPromises();
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        placeTypes: ['conservation_area', 'ramsar_site'],
        ecoregionIds: ['e1'],
      }),
      expect.any(AbortSignal)
    );

    await typeButton(wrapper, 'Ecoregions').trigger('click');
    await flushPromises();
    expect(loadPilotPlaceWindow).toHaveBeenLastCalledWith(
      expect.objectContaining({
        placeTypes: ['conservation_area', 'ecoregion', 'ramsar_site'],
        ecoregionIds: [],
      }),
      expect.any(AbortSignal)
    );
    expect(store.filtering).toBe(false);
    expect(store.ecoregionsKept).toEqual([savanna]);
  });
});
