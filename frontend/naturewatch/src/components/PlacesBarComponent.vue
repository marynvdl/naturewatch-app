<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { PHONE } from '@/components/screenTiers';
import {
  ArrowDownUp,
  Check,
  Scan,
  Search,
  SlidersHorizontal,
} from '@lucide/vue';
import PlaceCard from '@/components/PlaceCard.vue';
import AdminPlaceList from '@/components/AdminPlaceList.vue';
import AdminCorrections from '@/components/AdminCorrections.vue';
import PlacesFilterDialog from '@/components/PlacesFilterDialog.vue';
import PlaceTypeButtons from '@/components/PlaceTypeButtons.vue';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  loadPilotPlaceFilterStats,
  loadPilotPlaceRank,
  loadPilotPlaceWindow,
  loadPlaceSearchWindow,
  type PlaceSummary,
  type PlaceWindowQuery,
  PLACE_LIST_LIMIT,
  PLACE_TYPE,
} from '@/places/api';
import {
  CROPLAND_FULL,
  ECOREGION_TYPE,
  RECOGNITION_BUTTONS,
  isRecognitionButtonType,
  type RecognitionButtonType,
  type FigureRange,
  type PlaceSort,
} from '@/places/display';
import {
  cardNote,
  loadBoundaryNotes,
  reviewViewOf,
  type BoundaryNote,
} from '@/places/boundaryReview';
import {
  loadOverlapNotes,
  overlapCardNote,
  type OverlapNote,
} from '@/places/overlapReview';
import { loadSuggestedCounts } from '@/places/images';
import { mainPhotoOf, requestMainPhotos } from '@/places/mainPhotos';
import usePlacesStore from '@/store/PlacesStore';
import useAuthStore from '@/store/AuthStore';

const placesStore = usePlacesStore();
const auth = useAuthStore();

type PlaceTypeId =
  'protected_area' | 'ecoregion' | 'country' | RecognitionButtonType;

const mainTypes: { id: PlaceTypeId; label: string }[] = [
  { id: 'protected_area', label: 'Conservation areas' },
  { id: 'ecoregion', label: 'Ecoregions' },
  { id: 'country', label: 'Countries' },
];

/** Whether More… has added the recognition buttons. */
const showMore = ref(false);
const placeTypeButtons = computed(() =>
  showMore.value ? [...mainTypes, ...RECOGNITION_BUTTONS] : mainTypes
);
/** The attention or withdrawn list, when one of them is open. */
const placeListKind = computed(() =>
  placesStore.adminList === 'attention' || placesStore.adminList === 'withdrawn'
    ? placesStore.adminList
    : null
);
/** Countries is chosen on its own. It lists nothing yet. */
const ALONE: PlaceTypeId[] = ['country'];

/** The type buttons that are on, in the order they were chosen. */
const placeTypes = ref<PlaceTypeId[]>([]);
/** Whether any type button is on. */
const anyType = computed(() => placeTypes.value.length > 0);
/**
 * Whether the photo filter is on. With no type on, the list then holds every
 * type with a button.
 */
const photoMode = computed(() => placesStore.photoSuggestions);
/** The boundary review filter is on: cards open the Status tab. */
const reviewMode = computed(() => placesStore.boundaryReview !== null);
/** The link review filter is on: cards open the Related tab. */
const linkMode = computed(() => placesStore.overlapReview !== null);
/** An admin filter is on, which lists every type when none is chosen. */
const adminFilterMode = computed(
  () => photoMode.value || reviewMode.value || linkMode.value
);
/** The stored place types listed and drawn, in button order. Empty when none is. */
const listedTypes = computed<string[]>(() =>
  placeTypeButtons.value
    .map(button => button.id)
    .filter(id => placeTypes.value.includes(id))
    .flatMap(id => {
      if (id === 'protected_area') return [PLACE_TYPE];
      if (id === 'ecoregion') return [ECOREGION_TYPE];
      if (isRecognitionButtonType(id)) return [id];
      return [];
    })
);
/** The listed types as one value, so a watcher sees a change only when they change. */
const listedKey = computed(() => listedTypes.value.join(','));

watch(
  listedKey,
  () => {
    placesStore.listTypes = [...listedTypes.value];
    // Recognitions and ecoregions have no cropland figure to sort by.
    if (placesStore.sizeOnly && sort.value.startsWith('cropland'))
      sort.value = 'size-desc';
  },
  { flush: 'sync' }
);
const listStatus = ref<'idle' | 'loading' | 'ok' | 'unconfigured' | 'error'>(
  'idle'
);
const nothingStored = 'Well, this is awkward. We have nothing to show.';
const places = ref<PlaceSummary[]>([]);
/** Matching rows before the first loaded one. A place's number is this plus its index plus one. */
const windowStart = ref(0);
const matchTotal = ref(0);
const storedCount = ref(0);
/** The place types and ecoregions whose filter charts are loaded, as `statsFor`. */
const statsKey = ref<string | null>(null);
const sizeFull = ref<FigureRange>([1, 1]);
const sizeBins = ref<number[]>([]);
const intactBins = ref<number[]>([]);
const query = ref('');
const resultsList = ref<HTMLElement | null>(null);
const moreSentinel = ref<HTMLElement | null>(null);
const earlierSentinel = ref<HTMLElement | null>(null);
const loadingEarlier = ref(false);
const loadingMore = ref(false);
const moreExhausted = ref(false);
let listRequest = 0;
/** Cancels the list requests in flight when a newer list query starts. */
let listAbort: AbortController | null = null;

/**
 * Cancel the list requests in flight and start a new set.
 * @returns The signal for the new requests.
 */
function newListSignal(): AbortSignal {
  listAbort?.abort();
  listAbort = new AbortController();
  return listAbort.signal;
}
let listWait: ReturnType<typeof setTimeout> | null = null;
let moreObserver: IntersectionObserver | null = null;
const WINDOW_AHEAD = PLACE_LIST_LIMIT / 2;
const listWaitMs = import.meta.env.MODE === 'test' ? 0 : 200;

const needle = computed(() => query.value.trim());
const searchingAll = computed(
  () => !anyType.value && !adminFilterMode.value && needle.value.length > 0
);
const allSortOptions: { id: PlaceSort; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'size-desc', label: 'Size, largest first' },
  { id: 'size-asc', label: 'Size, smallest first' },
  { id: 'cropland-desc', label: 'Cropland %, highest first' },
  { id: 'cropland-asc', label: 'Cropland %, lowest first' },
  { id: 'intact-desc', label: 'Intact %, highest first' },
  { id: 'intact-asc', label: 'Intact %, lowest first' },
];
/** Recognition and ecoregion lists sort by name and size only. */
const sortOptions = computed(() =>
  placesStore.sizeOnly
    ? allSortOptions.filter(option => !option.id.startsWith('cropland'))
    : allSortOptions
);
const sort = ref<PlaceSort>('size-desc');
const sortOpen = ref(false);
const filterOpen = ref(false);
const filterButton = ref<HTMLButtonElement | null>(null);

watch(filterOpen, async open => {
  if (open) {
    // The filter counts every place, not only those in view.
    placesStore.listInView = false;
    // With no type on, the size range is read when Filter opens.
    if (!showList.value) void ensureStats();
    return;
  }
  await nextTick();
  filterButton.value?.focus();
});
const sortLabel = computed(
  () => sortOptions.value.find(option => option.id === sort.value)?.label ?? ''
);

/**
 * Choose an order and close the menu.
 * @param id - The order.
 */
function chooseSort(id: PlaceSort) {
  sort.value = id;
  sortOpen.value = false;
}

const shown = computed(() => places.value);

/** Read the main photographs of the cards shown. */
watch(
  () => shown.value.map(place => place.id),
  ids => requestMainPhotos(ids),
  { immediate: true }
);
const emptyMessage = computed(() =>
  storedCount.value === 0 && !placesStore.filtering && !needle.value
    ? nothingStored
    : 'No places match.'
);
/** Whether a place type with stored places is listed, or an admin filter lists every type. */
const showList = computed(
  () =>
    listedTypes.value.length > 0 || (adminFilterMode.value && !anyType.value)
);
/** Whether a loaded list has a count to show beside the tools. */
const showCount = computed(() => showList.value && listStatus.value === 'ok');
const countText = computed(() => {
  const total = matchTotal.value;
  const count = shown.value.length;
  const noun = total === 1 ? 'place' : 'places';
  return count === total ? `${total} ${noun}` : `${count} of ${total} ${noun}`;
});
const showNames = computed(() => showList.value || searchingAll.value);
const listExtent = computed(() =>
  placesStore.listInView ? placesStore.viewBounds : null
);

/**
 * The list query for the current search, sort, filters, and extent.
 * @param offset - Matching rows to skip when loading the next page.
 * @returns Arguments for the bounded place query.
 */
function listQuery(offset = 0): PlaceWindowQuery {
  return {
    search: needle.value,
    searchPrefix: searchingAll.value,
    sort: sort.value,
    sizeMin: placesStore.sizeKept[0],
    sizeMax: placesStore.sizeKept[1],
    cropMin: CROPLAND_FULL[0],
    cropMax: CROPLAND_FULL[1],
    intactMin: placesStore.intactKept[0],
    intactMax: placesStore.intactKept[1],
    extent: listExtent.value,
    offset,
    placeTypes: queryTypes.value,
    ecoregionIds: placesStore.ecoregionIds,
    countries: placesStore.countryCodes,
    designations: placesStore.designationNames,
    photoSuggestions: photoMode.value,
    boundaryReview: placesStore.boundaryReview,
    overlapReview: placesStore.overlapReview,
  };
}

/**
 * The element that actually scrolls the cards.
 * On a narrow screen that is the whole Places column, not the list.
 * @returns The scroller, or null before the list is drawn.
 */
function listScroller(): HTMLElement | null {
  const list = resultsList.value;
  if (!list) return null;
  return getComputedStyle(list).overflowY === 'visible'
    ? (list.closest<HTMLElement>('.places-results') ?? list)
    : list;
}

/** Draw the conservation areas when they are hidden. */
function showBoundaries() {
  if (!placesStore.visible) placesStore.toggle();
}

/**
 * Choose a place from the list. The boundaries are drawn, and Conservation
 * areas is switched on, so the place shows on the map even when the list came
 * from a search.
 * @param place - The chosen card's place.
 */
/** A phone. */
const narrow = useMediaQuery(PHONE);
/** The search was used since the open place was chosen. */
const searching = ref(false);
watch(
  () => placesStore.selectedId,
  () => {
    searching.value = false;
  }
);
/**
 * On a phone, an open place shrinks Places to its heading and search, so the
 * profile has the screen. Using the search brings the list back.
 */
const compact = computed(
  () => narrow.value && !!placesStore.selectedId && !searching.value
);

/**
 *
 */
function chooseResult(place: PlaceSummary) {
  const id = place.id;
  // With the photo filter on, a card opens the place on its Photos tab.
  if (photoMode.value && placesStore.selectedId !== id) {
    showBoundaries();
    placesStore.openWithPhotos(id);
    return;
  }
  // With the link review filter on, a card opens its Related tab.
  if (linkMode.value && placesStore.selectedId !== id) {
    showBoundaries();
    placesStore.openForLinkReview(id);
    return;
  }
  // With the boundary review filter on, a card opens its Status tab.
  if (reviewMode.value && placesStore.selectedId !== id) {
    showBoundaries();
    placesStore.openFromAdminList(id);
    return;
  }
  if (placesStore.selectedId !== id) {
    // A search across every type turns on the chosen place's type, when it has a button
    if (!anyType.value) {
      const type = place.place_type_id ?? PLACE_TYPE;
      if (type === PLACE_TYPE) placeTypes.value = ['protected_area'];
      else if (type === ECOREGION_TYPE) placeTypes.value = ['ecoregion'];
      else if (isRecognitionButtonType(type)) {
        showMore.value = true;
        placeTypes.value = [type];
      }
    }
    showBoundaries();
  }
  placesStore.selectPlace(id);
}

/**
 * The window for the current list: one place type, or every type while
 * searching with no type selected.
 * @param query - The list query.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns The window, or why it could not be loaded.
 */
function loadWindow(query: PlaceWindowQuery, signal?: AbortSignal) {
  return searchingAll.value
    ? loadPlaceSearchWindow(query, signal)
    : loadPilotPlaceWindow(query, signal);
}

/** Remove the conservation areas when they are drawn. */
function hideBoundaries() {
  if (placesStore.visible) placesStore.toggle();
}

/** Every stored type with a button, whose size range Filter uses with no type on. */
const BUTTON_TYPES = [
  PLACE_TYPE,
  ECOREGION_TYPE,
  ...RECOGNITION_BUTTONS.map(button => button.id),
];
/** The types the filter's size range is read for: the listed ones, or every button's. */
const statsTypes = computed(() =>
  listedTypes.value.length ? listedTypes.value : BUTTON_TYPES
);
/**
 * The types the list reads: the listed ones, every button's while an admin
 * filter lists every type, or else conservation areas.
 */
const queryTypes = computed(() => {
  if (listedTypes.value.length) return listedTypes.value;
  return adminFilterMode.value ? BUTTON_TYPES : [PLACE_TYPE];
});
/** The stats types and the applied choices, which the filter charts follow. */
const statsFor = computed(() =>
  JSON.stringify([
    statsTypes.value,
    placesStore.ecoregionIds,
    placesStore.countryCodes,
    placesStore.designationNames,
  ])
);

/** A type turned on or off in the open Filter window updates its chart. */
watch(statsFor, () => {
  if (filterOpen.value) void ensureStats();
});

/** Load the stored size range and chart counts once per listed types and applied choices. */
async function ensureStats() {
  const key = statsFor.value;
  if (statsKey.value === key) return;
  const result = await loadPilotPlaceFilterStats([...statsTypes.value], {
    ecoregionIds: [...placesStore.ecoregionIds],
    countries: [...placesStore.countryCodes],
    designations: [...placesStore.designationNames],
  });
  if (result.status !== 'ok' || statsFor.value !== key) return;
  statsKey.value = key;
  storedCount.value = result.stats.placeCount;
  sizeFull.value = result.stats.sizeFull;
  sizeBins.value = result.stats.sizeBins;
  intactBins.value = result.stats.intactBins;
}

/** Load the names that match the current list query. */
async function refreshList() {
  if (!showList.value && !searchingAll.value) return;
  const request = ++listRequest;
  const signal = newListSignal();
  loadingMore.value = false;
  loadingEarlier.value = false;
  moreExhausted.value = false;
  const first = listStatus.value === 'idle';
  if (first) listStatus.value = 'loading';
  if (showList.value) await ensureStats();
  const result = await loadWindow(listQuery(0), signal);
  if (request !== listRequest) return;
  listStatus.value = result.status === 'ok' ? 'ok' : result.status;
  if (result.status === 'ok') {
    places.value = result.places;
    windowStart.value = 0;
    matchTotal.value = result.total;
    await nextTick();
    const scroller = listScroller();
    if (scroller) scroller.scrollTop = 0;
  }
}

/** Load the next 50 when the end of the list is in view. */
async function loadMore() {
  if (loadingMore.value) return;
  if (listStatus.value !== 'ok') return;
  if (windowStart.value + places.value.length >= matchTotal.value) return;
  const request = listRequest;
  const offset = windowStart.value + places.value.length;
  loadingMore.value = true;
  const result = await loadWindow(listQuery(offset), listAbort?.signal);
  if (request !== listRequest) return;
  loadingMore.value = false;
  if (result.status !== 'ok') return;
  matchTotal.value = result.total;
  const have = new Set(places.value.map(place => place.id));
  const extra = result.places.filter(place => !have.has(place.id));
  if (extra.length === 0) {
    moreExhausted.value = true;
    return;
  }
  places.value = [...places.value, ...extra];
}

/** Load the 50 rows before the first loaded one, keeping the view where it is. */
async function loadEarlier() {
  if (loadingEarlier.value || windowStart.value === 0) return;
  if (listStatus.value !== 'ok') return;
  const request = listRequest;
  const offset = Math.max(0, windowStart.value - PLACE_LIST_LIMIT);
  loadingEarlier.value = true;
  const result = await loadWindow(listQuery(offset), listAbort?.signal);
  if (request !== listRequest) return;
  loadingEarlier.value = false;
  if (result.status !== 'ok') return;
  const have = new Set(places.value.map(place => place.id));
  const fresh = result.places.filter(place => !have.has(place.id));
  const scroller = listScroller();
  const before = scroller?.scrollHeight ?? 0;
  places.value = [...fresh, ...places.value];
  windowStart.value = offset;
  await nextTick();
  if (scroller) scroller.scrollTop += scroller.scrollHeight - before;
}

/**
 * Replace the list with the rows around a place, so the place keeps its
 * ranked position and the places before and after it are loaded.
 * @param id - The place to centre on.
 * @returns Whether the place is now in the list.
 */
async function loadAround(id: string): Promise<boolean> {
  // The search across every type has no rank to centre on
  if (searchingAll.value) return false;
  const request = ++listRequest;
  const signal = newListSignal();
  const ranked = await loadPilotPlaceRank(listQuery(), id, signal);
  if (request !== listRequest) return false;
  if (ranked.status !== 'ok' || ranked.rank === null) return false;
  const offset = Math.max(0, ranked.rank - WINDOW_AHEAD);
  const result = await loadPilotPlaceWindow(listQuery(offset), signal);
  if (request !== listRequest || result.status !== 'ok') return false;
  loadingMore.value = false;
  loadingEarlier.value = false;
  moreExhausted.value = false;
  places.value = result.places;
  windowStart.value = offset;
  matchTotal.value = result.total;
  await nextTick();
  return result.places.some(place => place.id === id);
}

/** Watch the ends of the list so scrolling loads the rows beyond them. */
function watchMore() {
  moreObserver?.disconnect();
  moreObserver = null;
  const root = listScroller();
  if (typeof IntersectionObserver === 'undefined' || !root) return;
  const later = moreSentinel.value;
  const earlier = earlierSentinel.value;
  const hasLater =
    later &&
    !moreExhausted.value &&
    windowStart.value + places.value.length < matchTotal.value;
  const hasEarlier = earlier && windowStart.value > 0;
  if (!hasLater && !hasEarlier) return;
  moreObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        if (entry.target === earlier) void loadEarlier();
        else void loadMore();
      });
    },
    { root, rootMargin: '80px' }
  );
  if (hasLater) moreObserver.observe(later);
  if (hasEarlier) moreObserver.observe(earlier);
}

/** Wait for typing or a map move before querying again. */
function scheduleList() {
  if (listWaitMs === 0) {
    void refreshList();
    return;
  }
  if (listWait) clearTimeout(listWait);
  listWait = setTimeout(() => {
    listWait = null;
    void refreshList();
  }, listWaitMs);
}

watch(
  () =>
    [
      listedKey.value,
      needle.value,
      searchingAll.value,
      sort.value,
      placesStore.sizeKept[0],
      placesStore.sizeKept[1],
      placesStore.listInView,
      listExtent.value,
      placesStore.ecoregionIds.join(','),
      photoMode.value,
      placesStore.boundaryReview,
      placesStore.overlapReview,
      placesStore.countryCodes.join(','),
      JSON.stringify(placesStore.designationNames),
      placesStore.intactKept[0],
      placesStore.intactKept[1],
    ] as const,
  (next, previous) => {
    if (!showList.value && !searchingAll.value) return;
    const moved =
      previous != null && next[6] === previous[6] && next[7] !== previous[7];
    const typed =
      previous != null &&
      next[1] !== previous[1] &&
      next[0] === previous[0] &&
      next[3] === previous[3] &&
      next[6] === previous[6];
    if (moved || typed) scheduleList();
    else void refreshList();
  }
);

/** Return to the panel with no list and no drawn boundaries. */
function clearPlaces() {
  placeTypes.value = [];
  placesStore.listInView = true;
  placesStore.clearSelection();
  hideBoundaries();
}

/**
 * Turn a place type on, or off when it is on. Conservation areas, Ecoregions,
 * and the recognition types can be on together: the list holds them all, and
 * the map draws them all, ecoregions below the rest. Countries is on alone and
 * has no stored places. Turning a type off closes the open place.
 */
function selectPlaceType(type: PlaceTypeId) {
  placesStore.adminList = null;
  if (placeTypes.value.includes(type)) {
    placeTypes.value = placeTypes.value.filter(id => id !== type);
    placesStore.clearSelection();
    if (!anyType.value) clearPlaces();
    else if (!showList.value) hideBoundaries();
    return;
  }
  if (ALONE.includes(type)) {
    placeTypes.value = [type];
    placesStore.clearSelection();
    if (showList.value) showBoundaries();
    else hideBoundaries();
    return;
  }
  placeTypes.value = [
    ...placeTypes.value.filter(id => !ALONE.includes(id)),
    type,
  ];
  showBoundaries();
}

/** An admin list, opened from the Profile panel, lists in place of a type. */
watch(
  () => placesStore.adminList,
  open => {
    if (!open) return;
    query.value = '';
    clearPlaces();
  }
);

/** Typing a search closes an admin list. */
watch(needle, text => {
  if (text) placesStore.adminList = null;
});

/** Signing out or leaving the admin role closes an admin list. */
watch(
  () => auth.isAdmin,
  isAdmin => {
    if (!isAdmin) placesStore.adminList = null;
  }
);

/** Leaving Edit mode, or the admin role, turns the photo and review filters off. */
watch(
  () => auth.isAdmin && auth.editMode,
  editing => {
    if (
      !editing &&
      (placesStore.photoSuggestions ||
        placesStore.boundaryReview ||
        placesStore.overlapReview)
    )
      placesStore.applyFilter({ photos: false, review: null, links: null });
  }
);

/** Each card's boundary review, while the review filter is on. */
const reviewNotes = ref<Record<string, BoundaryNote>>({});
let notesRequest = 0;

/**
 * Read the boundary reviews of the listed places.
 * @param ids - The places to read.
 * @returns The reviews, or null when they could not be read or a newer read started.
 */
async function readNotes(ids: string[]) {
  const request = ++notesRequest;
  const result = await loadBoundaryNotes(ids);
  if (request !== notesRequest || result.status !== 'ok') return null;
  return result.notes;
}

/** The reviews of new cards. */
watch(
  () => (reviewMode.value ? shown.value.map(place => place.id) : null),
  async ids => {
    if (!ids) {
      reviewNotes.value = {};
      return;
    }
    const missing = ids.filter(id => !(id in reviewNotes.value));
    if (!missing.length) return;
    const notes = await readNotes(missing);
    if (notes) reviewNotes.value = { ...reviewNotes.value, ...notes };
  }
);

/**
 * An area made an additional designation leaves the list at once, unless a
 * search, a chosen designation, or an admin's review filter keeps it, and the
 * list does not move. One
 * that is a management unit again comes back when the list is read again.
 */
watch(
  () => placesStore.designationIds,
  (ids, before) => {
    if (
      needle.value ||
      adminFilterMode.value ||
      placesStore.designationNames.length
    )
      return;
    const gone = new Set(ids);
    if (before.some(id => !gone.has(id))) {
      void refreshList();
      return;
    }
    const kept = places.value.filter(place => !gone.has(place.id));
    matchTotal.value -= places.value.length - kept.length;
    places.value = kept;
  }
);

/**
 * After a boundary is reviewed, read the reviews again. A place that left the
 * chosen view leaves the list. An open place stays open.
 */
watch(
  () => placesStore.adminListVersion,
  async () => {
    const view = placesStore.boundaryReview;
    if (!view || !places.value.length) return;
    const ids = places.value.map(place => place.id);
    const notes = await readNotes(ids);
    if (!notes) return;
    reviewNotes.value = notes;
    const kept = places.value.filter(place => {
      const note = notes[place.id];
      return note && reviewViewOf(note.qcStatus, note.eligibility) === view;
    });
    matchTotal.value -= places.value.length - kept.length;
    places.value = kept;
  }
);

/** Each card's proposed links, while the link review filter is on. */
const linkNotes = ref<Record<string, OverlapNote>>({});
let linkNotesRequest = 0;

/**
 * Read the proposed links of the listed places, of the chosen kind.
 * @param ids - The places to read.
 * @returns The notes, or null when they could not be read or a newer read started.
 */
async function readLinkNotes(ids: string[]) {
  const request = ++linkNotesRequest;
  const result = await loadOverlapNotes(ids, placesStore.overlapReview);
  if (request !== linkNotesRequest || result.status !== 'ok') return null;
  return result.notes;
}

/** The proposed links of new cards. A new kind reads them all again. */
watch(
  () =>
    linkMode.value
      ? ([
          shown.value.map(place => place.id),
          placesStore.overlapReview,
        ] as const)
      : null,
  async (next, previous) => {
    if (!next) {
      linkNotes.value = {};
      return;
    }
    if (previous && previous[1] !== next[1]) linkNotes.value = {};
    const missing = next[0].filter(id => !(id in linkNotes.value));
    if (!missing.length) return;
    const notes = await readLinkNotes(missing);
    if (!notes) return;
    const read = Object.fromEntries(
      missing.map(id => [
        id,
        notes[id] ?? { count: 0, otherName: null, share: null },
      ])
    );
    linkNotes.value = { ...linkNotes.value, ...read };
  }
);

/**
 * After a link is decided, read the proposed links again. A place with none of
 * the chosen kind left leaves the list. An open place stays open.
 */
watch(
  () => placesStore.adminListVersion,
  async () => {
    if (!placesStore.overlapReview || !places.value.length) return;
    const ids = places.value.map(place => place.id);
    const notes = await readLinkNotes(ids);
    if (!notes) return;
    linkNotes.value = Object.fromEntries(
      ids.map(id => [
        id,
        notes[id] ?? { count: 0, otherName: null, share: null },
      ])
    );
    const kept = places.value.filter(place => notes[place.id]?.count);
    matchTotal.value -= places.value.length - kept.length;
    places.value = kept;
  }
);

/** Suggested photographs per listed place, while the photo filter is on. */
const suggestedCounts = ref<Record<string, number>>({});
let countsRequest = 0;

/**
 * Read how many photographs are suggested for the listed places.
 * @param ids - The places to read.
 * @returns The counts, or null when they could not be read or a newer read started.
 */
async function readCounts(ids: string[]) {
  const request = ++countsRequest;
  const result = await loadSuggestedCounts(ids);
  if (request !== countsRequest || result.status !== 'ok') return null;
  return result.counts;
}

/** The cards in order, for Next place, and the counts of new cards. */
watch(
  () => (photoMode.value ? shown.value.map(place => place.id) : null),
  async ids => {
    placesStore.photoListIds = ids ?? [];
    if (!ids) {
      suggestedCounts.value = {};
      return;
    }
    const missing = ids.filter(id => !(id in suggestedCounts.value));
    if (!missing.length) return;
    const counts = await readCounts(missing);
    if (!counts) return;
    const read = Object.fromEntries(missing.map(id => [id, counts[id] ?? 0]));
    suggestedCounts.value = { ...suggestedCounts.value, ...read };
  }
);

/**
 * After a photograph is reviewed, read the counts again. A place with none
 * left leaves the list. An open place stays open.
 */
watch(
  () => placesStore.photoCountsVersion,
  async () => {
    if (!photoMode.value || !places.value.length) return;
    const ids = places.value.map(place => place.id);
    const counts = await readCounts(ids);
    if (!counts) return;
    suggestedCounts.value = Object.fromEntries(
      ids.map(id => [id, counts[id] ?? 0])
    );
    const kept = places.value.filter(place => counts[place.id]);
    matchTotal.value -= places.value.length - kept.length;
    places.value = kept;
  }
);

/**
 * A card's tag with how many photographs are suggested, while the photo filter is on.
 * @param id - The place.
 * @returns For example `3 suggested`, or null.
 */
function photoNote(id: string): string | null {
  const count = photoMode.value ? suggestedCounts.value[id] : undefined;
  return count ? `${count} suggested` : null;
}

/**
 * A card's note while the review filter is on: its warnings and points, or
 * the note on a boundary left out or needing fixing.
 * @param id - The place.
 * @returns The note, or null.
 */
function reviewNoteOf(id: string): string | null {
  const photos = photoNote(id);
  if (photos) return photos;
  const links = linkMode.value ? linkNotes.value[id] : undefined;
  if (links?.count) return overlapCardNote(links);
  const note = reviewMode.value ? reviewNotes.value[id] : undefined;
  return note ? cardNote(note) || null : null;
}

/** A card's tag: its review note, or that it is an additional designation. */
function cardNoteOf(id: string): string | null {
  return (
    reviewNoteOf(id) ??
    (placesStore.designationIds.includes(id) ? 'Additional designation' : null)
  );
}

/** Show or hide the recognition buttons. Less clears a selected one. */
function toggleMore() {
  showMore.value = !showMore.value;
  if (!showMore.value && placeTypes.value.some(isRecognitionButtonType)) {
    placeTypes.value = placeTypes.value.filter(
      id => !isRecognitionButtonType(id)
    );
    placesStore.clearSelection();
    if (!anyType.value) clearPlaces();
  }
}

watch(
  () =>
    [
      places.value.length,
      windowStart.value,
      matchTotal.value,
      listStatus.value,
    ] as const,
  () => {
    void nextTick(watchMore);
  }
);

onBeforeUnmount(() => {
  listAbort?.abort();
  moreObserver?.disconnect();
  moreObserver = null;
});

/**
 * Scroll a place chosen on the map to the top of the list. When the place is
 * not loaded, load the rows around its ranked position first. The profile
 * opens either way.
 */
watch(
  () => [placesStore.selectedId, placesStore.selectedFrom] as const,
  async ([id, source]) => {
    if (!id || source !== 'map') return;
    if (!showList.value && !searchingAll.value) return;
    await nextTick();
    const find = () =>
      resultsList.value?.querySelector<HTMLElement>(
        `[data-place-id="${CSS.escape(id)}"]`
      );
    if (!find() && !(await loadAround(id))) return;
    if (placesStore.selectedId !== id) return;
    const list = resultsList.value;
    const row = find();
    if (!list || !row) return;
    const scroller = listScroller() ?? list;
    const top = Math.max(
      scroller.getBoundingClientRect().top,
      list.getBoundingClientRect().top
    );
    scroller.scrollTop += row.getBoundingClientRect().top - top;
  }
);
</script>

<template>
  <div
    class="places-frame"
    :class="{ 'has-detail': placesStore.selectedId, 'is-compact': compact }"
  >
    <div
      class="places-bar places-results map-panel nw"
      :class="{ 'has-results': anyType || adminFilterMode }"
    >
      <h2 class="places-title panel-heading">Places</h2>
      <div class="places-search">
        <Search class="places-search-icon" aria-hidden="true" />
        <input
          v-model="query"
          type="search"
          placeholder="Search places"
          aria-label="Search places"
          @focus="searching = true"
        />
        <kbd class="places-kbd" aria-hidden="true">/</kbd>
      </div>
      <PlaceTypeButtons
        :buttons="placeTypeButtons"
        :selected="placeTypes"
        :show-more="showMore"
        @select="id => selectPlaceType(id as PlaceTypeId)"
        @more="toggleMore"
      />
      <div class="places-tools">
        <div class="places-tool-buttons">
          <Popover v-model:open="sortOpen">
            <PopoverTrigger as-child>
              <button
                type="button"
                class="places-tool map-control"
                :aria-label="`Sort places, ${sortLabel}`"
              >
                <ArrowDownUp :size="16" aria-hidden="true" />
                Sort
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              class="places-sort-menu nw:z-[1200] nw:w-60 nw:gap-0 nw:p-1 nw:shadow-none"
            >
              <div role="radiogroup" aria-label="Sort places">
                <button
                  v-for="option in sortOptions"
                  :key="option.id"
                  type="button"
                  role="radio"
                  class="places-sort-option"
                  :aria-checked="sort === option.id"
                  @click="chooseSort(option.id)"
                >
                  {{ option.label }}
                  <Check
                    v-if="sort === option.id"
                    :size="16"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </PopoverContent>
          </Popover>
          <button
            ref="filterButton"
            type="button"
            class="places-tool places-filter-toggle map-control"
            :class="{ 'is-on': placesStore.filtering }"
            aria-haspopup="dialog"
            @click="filterOpen = true"
          >
            <SlidersHorizontal :size="16" aria-hidden="true" />
            Filter
          </button>
          <button
            type="button"
            class="places-tool places-extent-toggle map-control"
            :class="{ 'is-on': placesStore.listInView }"
            :aria-pressed="placesStore.listInView"
            aria-label="Limit list to the map view"
            @click="placesStore.listInView = !placesStore.listInView"
          >
            <Scan :size="16" aria-hidden="true" />
            In view
          </button>
        </div>
        <p v-if="showCount" class="places-count">{{ countText }}</p>
        <PlacesFilterDialog
          v-model:open="filterOpen"
          :size-full="sizeFull"
          :size-bins="sizeBins"
          :intact-bins="intactBins"
          :search="needle"
          :search-prefix="searchingAll"
          :extent="listExtent"
          :matched-total="matchTotal"
          :place-types="listedTypes"
          :count-types="statsTypes"
        >
          <template #types>
            <PlaceTypeButtons
              :buttons="placeTypeButtons"
              :selected="placeTypes"
              :show-more="showMore"
              @select="id => selectPlaceType(id as PlaceTypeId)"
              @more="toggleMore"
            />
          </template>
        </PlacesFilterDialog>
      </div>
      <AdminPlaceList
        v-if="auth.isAdmin && placeListKind"
        :kind="placeListKind"
      />
      <AdminCorrections
        v-else-if="auth.isAdmin && placesStore.adminList === 'corrections'"
      />
      <template v-if="anyType || searchingAll || adminFilterMode">
        <p v-if="showNames && listStatus === 'loading'" class="places-status">
          Loading places.
        </p>
        <p
          v-if="showList && placesStore.status === 'error'"
          class="places-status"
        >
          The places could not be drawn.
        </p>
        <p
          v-if="
            showNames &&
            (placesStore.status === 'unconfigured' ||
              listStatus === 'unconfigured')
          "
          class="places-status"
        >
          The place store is not configured.
        </p>
        <p v-if="showNames && listStatus === 'error'" class="places-status">
          The places could not be loaded.
        </p>
        <div v-if="anyType && !showList" class="places-list">
          <p class="places-status">{{ nothingStored }}</p>
        </div>
        <div
          v-else-if="showNames && listStatus === 'ok'"
          ref="resultsList"
          class="places-list"
        >
          <p
            v-if="places.length === 0 || shown.length === 0"
            class="places-status"
          >
            {{ emptyMessage }}
          </p>
          <ul v-else aria-label="Place results">
            <li
              v-if="windowStart > 0"
              ref="earlierSentinel"
              class="places-more"
              aria-hidden="true"
            />
            <li
              v-for="(place, index) in shown"
              :key="place.id"
              :data-place-id="place.id"
            >
              <PlaceCard
                :name="place.name"
                :iso3="place.iso3"
                :area-km2="place.area_km2"
                :intact-percent="place.intact_percent"
                :designation="place.designation"
                :place-type-id="
                  place.place_type_id ?? listedTypes[0] ?? PLACE_TYPE
                "
                :current="placesStore.selectedId === place.id"
                :photo="mainPhotoOf(place.id)"
                :note="cardNoteOf(place.id)"
                :number="windowStart + index + 1"
                @click="chooseResult(place)"
                @highlight="on => placesStore.hoverPlace(place.id, on)"
              />
            </li>
          </ul>
          <div
            v-if="shown.length > 0 && windowStart + shown.length < matchTotal"
            ref="moreSentinel"
            class="places-more"
            aria-hidden="true"
          />
          <p v-if="loadingMore" class="places-status">Loading more places.</p>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.places-frame {
  display: flex;
  align-items: stretch;
  gap: 0;
  height: var(--places-list-height, 100dvh);
  max-height: 100dvh;
}

@media (min-width: 721px) {
  .places-frame.has-detail .places-results {
    border-right-width: 0;
  }
}

.places-results {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  width: var(--place-column, 360px);
  height: 100%;
  max-width: 100vw;
  min-height: 0;
  overflow: hidden;
  overscroll-behavior: contain;
  border-radius: 0;
}

.places-title,
.places-search,
.places-status {
  flex: none;
}

.places-title,
.places-search,
.places-list,
.places-status {
  width: 0;
  min-width: 100%;
}

.places-title {
  padding-right: 40px;
}

.places-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid #d5ddd6;
  border-radius: 12px;
  background: #f8f9f9;
  color: #3a3935;
}

.places-search-icon {
  width: 16px;
  height: 16px;
  flex: none;
  color: #5f7168;
}

.places-search input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
  color: inherit;
}

.places-search input::placeholder {
  color: #6f7d76;
}

.places-kbd {
  flex: none;
  font-family: inherit;
  font-size: 14px;
  color: #8a9690;
}

.places-status {
  margin: 0;
  font-size: 12px;
  color: #64748b;
}

/* Reaches into the left padding, which a scrolling box would otherwise clip. */
.places-list {
  flex: 1 1 auto;
  min-width: calc(100% + var(--map-panel-padding));
  min-height: 0;
  margin-left: calc(-1 * var(--map-panel-padding));
  padding-left: var(--map-panel-padding);
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* The phone tier (src/components/screenTiers.ts). */
/* The half-height column is too short to keep the header and a scrolling list. */
@media (max-width: 720px) {
  .places-results {
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  /* The close circle sits on the heading, so the heading stays put. */
  .places-title {
    position: sticky;
    top: calc(-1 * var(--map-panel-padding));
    z-index: 1;
    margin: calc(-1 * var(--map-panel-padding)) 0 0;
    padding-top: var(--map-panel-padding);
    padding-bottom: 8px;
    background: var(--background);
  }

  .places-list {
    flex: none;
    overflow: visible;
  }

  /* An open place leaves Places its heading and search. */
  .places-frame.is-compact {
    height: auto;
  }

  .places-frame.is-compact .places-results {
    height: auto;
    overflow: visible;
  }

  .places-frame.is-compact
    .places-results
    > :not(.places-title, .places-search) {
    display: none;
  }
}

.places-tools {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.places-tool-buttons {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.places-tool {
  flex: none;
  font-family: inherit;
  cursor: pointer;
}

.places-sort-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 9px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--foreground);
  font: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}

.places-sort-option:hover,
.places-sort-option:focus-visible {
  background: var(--accent);
  outline: none;
}

.places-sort-option[aria-checked='true'] {
  font-weight: 500;
}

.places-count {
  margin: 0 0 0 auto;
  font-size: 12px;
  color: var(--muted-foreground);
  white-space: nowrap;
}

.places-more {
  height: 1px;
}

.places-list ul {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 2px 0 8px;
  list-style: none;
}

.places-list li {
  position: relative;
  margin: 0;
  padding: 0;
}
</style>
