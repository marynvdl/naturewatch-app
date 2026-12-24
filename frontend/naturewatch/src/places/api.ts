import type { BoundaryReviewView } from '@/places/boundaryReview';
import type { OverlapReviewView } from '@/places/overlapReview';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseClient } from '@/plugins/supabase';
import {
  PLACE_TYPE,
  ECOREGION_TYPE,
  type FigureRange,
  type LngLatBounds,
  type PlaceSort,
} from '@/places/display';

/** Cards the places list shows at once. */
export const PLACE_LIST_LIMIT = 50;

/**
 * Published conservation-area boundaries. Each feature carries `id` (`places.id`),
 * `area_km2`, `area_role`, and `cropland_percent` when a figure is stored.
 */
export const PLACE_TILES_URL =
  'https://storage.googleapis.com/nature-watch-tiles/places/protected-areas/v1/places.pmtiles';

/** Vector layer inside the places archive. */
export const PLACE_TILE_LAYER = 'places';

/**
 * Published recognition boundaries. Each feature carries `id` (`places.id`),
 * `area_km2`, and `place_type_id`.
 */
export const RECOGNITION_TILES_URL =
  'https://storage.googleapis.com/nature-watch-tiles/places/recognitions/v1/recognitions.pmtiles';

/** Vector layer inside the recognitions archive. */
export const RECOGNITION_TILE_LAYER = 'recognitions';

/** Published ecoregion boundaries. Each feature carries `id` (`places.id`) and `area_km2`. */
export const ECOREGION_TILES_URL =
  'https://storage.googleapis.com/nature-watch-tiles/places/ecoregions/v1/ecoregions.pmtiles';

export { PLACE_TYPE };

/** Vector layer inside the ecoregions archive. */
export const ECOREGION_TILE_LAYER = 'ecoregions';

const PLACE_COLUMNS =
  'id, name, place_type_id, designation, iso3, area_km2, site_id, release_month, source_name, citation, tagline, description, source_place_name, source_designation, source_iso3';

/** A card on the places list. */
export interface PlaceSummary {
  id: string;
  name: string;
  designation: string | null;
  iso3: string | null;
  area_km2: number | null;
  /** Stored cropland percent, or null when none is stored. */
  cropland_percent: number | null;
  /**
   * Intact percent in the latest year of the dominant pressure, or null when
   * the place was not counted. Left out by the search over every type.
   */
  intact_percent?: number | null;
  /** `place_types.id`, for the type on a card of a mixed list. */
  place_type_id?: string;
}

/** A published place. Its stats are read by `loadPlaceStats()`. */
export interface PlaceDetail {
  id: string;
  name: string;
  /** `place_types.id`, such as `conservation_area` or `ramsar_site`. */
  placeTypeId: string;
  designation: string | null;
  iso3: string | null;
  areaKm2: number | null;
  siteId: string | null;
  releaseMonth: string;
  sourceName: string;
  /** The release citation, shown as the profile's source line. */
  citation: string;
  /** Curated one-line fact, or null. */
  tagline: string | null;
  /** Curated plain-text description, or null. */
  description: string | null;
  /** What the source says, shown beside a curated value in edit mode. */
  source: PlaceSourceValues;
}

/** The source values that curated values override. */
export interface PlaceSourceValues {
  name: string;
  designation: string | null;
  /** Country codes joined by `;`, as in `iso3`. */
  iso3: string | null;
}

/** Fields an admin curates. Null resets a field to the source value. */
export interface PlaceCuration {
  display_name: string | null;
  tagline: string | null;
  description: string | null;
  designation: string | null;
  iso3: string[] | null;
}

/** Result of saving curated values. `curation` is null once every field is reset. */
export type CuratePlaceResult =
  | { status: 'ok'; curation: PlaceCuration | null }
  | { status: 'unconfigured' }
  | { status: 'error'; message: string };

/** Search, sort, filters, and optional map view for the list window. */
export interface PlaceWindowQuery {
  search: string;
  searchPrefix: boolean;
  sort: PlaceSort;
  sizeMin: number | null;
  sizeMax: number | null;
  cropMin: number;
  cropMax: number;
  /** Intact percent kept. Null or left out leaves an end open. */
  intactMin?: number | null;
  intactMax?: number | null;
  extent: LngLatBounds | null;
  /** Skip this many matching rows. Used to load the next 50. */
  offset?: number;
  /** Stored place types to list. Conservation areas when left out or empty. */
  placeTypes?: string[];
  /**
   * Keep only places with a confirmed `located_in` link to one of these
   * ecoregions (`places.id`). Every place when left out or empty.
   */
  ecoregionIds?: string[];
  /** Keep only places in one of these countries, by code. */
  countries?: string[];
  /**
   * Keep only conservation areas with one of these designations, additional
   * designations included. Other place types are not narrowed.
   */
  designations?: string[];
  /** Keep only places with suggested photographs. Admins only. */
  photoSuggestions?: boolean;
  /** Keep only places whose boundary is in this review view. Admins only. */
  boundaryReview?: BoundaryReviewView | null;
  /** Keep only places with a proposed link of this kind. Admins only. */
  overlapReview?: OverlapReviewView | null;
}

/** Result of loading the capped list. */
export type PlaceWindowResult =
  | { status: 'ok'; places: PlaceSummary[]; total: number }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Result of counting matches for the filter dialog. */
export type PlaceCountResult =
  | { status: 'ok'; total: number }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Stored size range and histogram counts for the filter charts. */
export interface PlaceFilterStats {
  placeCount: number;
  sizeFull: FigureRange;
  sizeBins: number[];
  croplandBins: number[];
  /** Intact percent, 40 bins from 0 to 100. */
  intactBins: number[];
}

/** Result of loading the filter charts. */
export type PlaceFilterStatsResult =
  | { status: 'ok'; stats: PlaceFilterStats }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Result of finding where one place sits in the list. */
export type PlaceRankResult =
  | { status: 'ok'; rank: number | null }
  | { status: 'unconfigured' }
  | { status: 'error' };

type WindowRow = PlaceSummary & { total_count: number | string };

/** Result of opening one place. */
export type PlaceLoadResult =
  | { status: 'ok'; place: PlaceDetail }
  | { status: 'missing' }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** A recognition of a place, shown as a badge on its profile. */
export interface PlaceRecognition {
  id: string;
  name: string;
  placeTypeId: string;
}

/** Result of reading a place's confirmed recognitions. */
export type PlaceRecognitionsResult =
  | { status: 'ok'; recognitions: PlaceRecognition[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Result of looking up the extent of one place. */
export type PlaceBoundsResult =
  | { status: 'ok'; bounds: LngLatBounds }
  | { status: 'missing' }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Result of reading the WDPCA release month for the map notice. */
export type PlaceReleaseResult =
  | { status: 'ok'; releaseMonth: string | null }
  | { status: 'unconfigured' }
  | { status: 'error' };

/**
 * List reads that may run at once. Each reads every listed place, 0.5 to 1.5 s
 * on the hosted database, and applying a filter starts several. Run all at
 * once, some went past the anonymous role's 3 s limit.
 */
const LIST_READS_AT_ONCE = 2;
let listReadsRunning = 0;
const listReadsWaiting: (() => void)[] = [];

/** What a list read returns, as a Supabase call does. */
interface ReadResult {
  data: unknown;
  error: unknown;
}

/**
 * Run a list read once fewer than `LIST_READS_AT_ONCE` are running. Reads
 * start in the order they asked. A read cancelled while it waits is not sent.
 * One that has started is not cancelled: the database would go on running
 * it, so it keeps its place until it ends, and the caller drops its result.
 * @param read - Starts the read. Called once there is room.
 * @param signal - Cancels the read while it waits.
 * @returns What the read returns, or an error when it was cancelled.
 */
async function listRead<T extends ReadResult>(
  read: () => PromiseLike<T>,
  signal?: AbortSignal
): Promise<T | { data: null; error: Error }> {
  if (listReadsRunning >= LIST_READS_AT_ONCE)
    await new Promise<void>(resolve => listReadsWaiting.push(resolve));
  if (signal?.aborted) {
    listReadsWaiting.shift()?.();
    return { data: null, error: new Error('cancelled') };
  }
  listReadsRunning += 1;
  try {
    return await read();
  } finally {
    listReadsRunning -= 1;
    listReadsWaiting.shift()?.();
  }
}

const PLACE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Browser client for place attributes and stats.
 * @returns The shared client, or null when Supabase is not configured.
 */
export function placesClient(): SupabaseClient | null {
  return supabaseClient();
}

/**
 * Arguments shared by the list window and the filter count.
 * @param query - Search, filters, and optional extent.
 * @returns Named arguments for the `place_matched` filters.
 */
function matchedArgs(query: Omit<PlaceWindowQuery, 'sort' | 'offset'>) {
  return {
    p_place_types: query.placeTypes?.length ? query.placeTypes : [PLACE_TYPE],
    p_search: query.search.trim(),
    p_search_prefix: query.searchPrefix,
    p_size_min: query.sizeMin,
    p_size_max: query.sizeMax,
    p_crop_min: query.cropMin,
    p_crop_max: query.cropMax,
    p_west: query.extent?.[0] ?? null,
    p_south: query.extent?.[1] ?? null,
    p_east: query.extent?.[2] ?? null,
    p_north: query.extent?.[3] ?? null,
    ...ecoregionArgs(query.ecoregionIds),
    ...countryArgs(query.countries),
    ...designationArgs(query.designations),
    ...photoArgs(query.photoSuggestions),
    ...reviewArgs(query.boundaryReview),
    ...overlapArgs(query.overlapReview),
    ...intactArgs(query.intactMin, query.intactMax),
  };
}

/**
 * The Intact arguments, only for an end that is set.
 * @param min - Lowest Intact percent kept, or null.
 * @param max - Highest Intact percent kept, or null.
 * @returns `p_intact_min` and `p_intact_max`, or nothing.
 */
function intactArgs(
  min: number | null | undefined,
  max: number | null | undefined
) {
  return {
    ...(min != null ? { p_intact_min: min } : {}),
    ...(max != null ? { p_intact_max: max } : {}),
  };
}

/**
 * The ecoregion argument, only when ecoregions are chosen.
 * @param ids - Chosen ecoregions.
 * @returns `p_ecoregion_ids`, or nothing.
 */
function ecoregionArgs(ids: string[] | undefined) {
  return ids?.length ? { p_ecoregion_ids: ids } : {};
}

/**
 * The country argument, only when countries are chosen.
 * @param codes - Chosen country codes.
 * @returns `p_iso3`, or nothing.
 */
function countryArgs(codes: string[] | undefined) {
  return codes?.length ? { p_iso3: codes } : {};
}

/**
 * The designation argument, only when designations are chosen.
 * @param names - Chosen designations.
 * @returns `p_designations`, or nothing.
 */
function designationArgs(names: string[] | undefined) {
  return names?.length ? { p_designations: names } : {};
}

/**
 * The boundary review filter argument, only when a view is chosen.
 * @param view - The review view, or null.
 * @returns `p_boundary_review`, or nothing.
 */
function reviewArgs(view: BoundaryReviewView | null | undefined) {
  return view ? { p_boundary_review: view } : {};
}

/**
 * The link review filter argument, only when a view is chosen.
 * @param view - The kind of proposed link, or null.
 * @returns `p_overlap_review`, or nothing.
 */
function overlapArgs(view: OverlapReviewView | null | undefined) {
  return view ? { p_overlap_review: view } : {};
}

/**
 * The photo filter argument, only when it is on.
 * @param on - Whether only places with suggested photographs are kept.
 * @returns `p_photo_suggestions`, or nothing.
 */
function photoArgs(on: boolean | undefined) {
  return on ? { p_photo_suggestions: true } : {};
}

/**
 * At most 50 stored places for `/places`, ordered by name.
 * Search is part of the query. The page receives at most 50 rows.
 * @param search - Text the name must contain.
 * @returns The window, or why it could not be loaded.
 */
export async function loadPilotPlaces(search = ''): Promise<PlaceWindowResult> {
  return loadPilotPlaceWindow({
    search,
    searchPrefix: false,
    sort: 'name',
    sizeMin: null,
    sizeMax: null,
    cropMin: 0,
    cropMax: 100,
    extent: null,
  });
}

/**
 * At most 50 pilot places for the current list query, plus how many match.
 * @param query - Search, sort, filters, and optional map extent.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns The window, or why it could not be loaded.
 */
export async function loadPilotPlaceWindow(
  query: PlaceWindowQuery,
  signal?: AbortSignal
): Promise<PlaceWindowResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(
    () =>
      supabase.rpc('place_window', {
        ...matchedArgs(query),
        p_sort: query.sort,
        p_limit: PLACE_LIST_LIMIT,
        ...(query.offset ? { p_offset: query.offset } : {}),
      }),
    signal
  );
  if (error || !data) return { status: 'error' };
  const rows = data as WindowRow[];
  const total = Number(rows[0]?.total_count ?? 0);
  return {
    status: 'ok',
    total,
    places: rows.map(row => ({
      id: row.id,
      name: row.name,
      place_type_id: row.place_type_id,
      designation: row.designation,
      iso3: row.iso3,
      area_km2: row.area_km2,
      cropland_percent: row.cropland_percent,
      intact_percent: row.intact_percent ?? null,
    })),
  };
}

/**
 * At most 50 listed places of every type whose names start with the search,
 * plus how many match. Used while no place type is selected. The size filter
 * applies. Cropland and the map view do not, as they are not shared by every
 * type; a cropland order falls back to largest first.
 * @param query - Search, sort, size filter, and offset.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns The window, or why it could not be loaded.
 */
export async function loadPlaceSearchWindow(
  query: PlaceWindowQuery,
  signal?: AbortSignal
): Promise<PlaceWindowResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const prefix = query.search.trim().replace(/[\\%_]/g, match => `\\${match}`);
  // Quoted, so a comma or bracket in the search does not split the `or` filter.
  const pattern = `"${`${prefix}%`.replace(/["\\]/g, match => `\\${match}`)}"`;
  let call = supabase
    .from('listed_places')
    .select('id, name, designation, iso3, area_km2, place_type_id', {
      count: 'exact',
    })
    .or(`name.ilike.${pattern},source_place_name.ilike.${pattern}`);
  if (query.sizeMin !== null) call = call.gte('area_km2', query.sizeMin);
  if (query.sizeMax !== null) call = call.lte('area_km2', query.sizeMax);
  if (query.sort === 'name') call = call.order('name');
  else
    call = call
      .order('area_km2', {
        ascending: query.sort === 'size-asc',
        nullsFirst: false,
      })
      .order('name');
  const offset = query.offset ?? 0;
  call = call.range(offset, offset + PLACE_LIST_LIMIT - 1);
  const { data, error, count } = await (signal
    ? call.abortSignal(signal)
    : call);
  if (error || !data) return { status: 'error' };
  return {
    status: 'ok',
    total: count ?? data.length,
    places: (
      data as (Omit<PlaceSummary, 'cropland_percent'> & {
        place_type_id: string;
      })[]
    ).map(row => ({ ...row, cropland_percent: null })),
  };
}

/**
 * Where one place sits in the list for the current query.
 * @param query - Search, sort, filters, and optional map extent.
 * @param id - `places.id`.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns The zero-based position, null when the place is not in the list, or why it could not be found.
 */
export async function loadPilotPlaceRank(
  query: Omit<PlaceWindowQuery, 'offset'>,
  id: string,
  signal?: AbortSignal
): Promise<PlaceRankResult> {
  if (!PLACE_ID.test(id)) return { status: 'ok', rank: null };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(
    () =>
      supabase.rpc('place_rank', {
        ...matchedArgs(query),
        p_sort: query.sort,
        p_id: id,
      }),
    signal
  );
  if (error) return { status: 'error' };
  return { status: 'ok', rank: data === null ? null : Number(data) };
}

/**
 * How many stored places match the list query.
 * @param query - Search, filters, and optional map extent.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns The count, or why it could not be loaded.
 */
export async function loadPilotPlaceWindowCount(
  query: Omit<PlaceWindowQuery, 'sort'>,
  signal?: AbortSignal
): Promise<PlaceCountResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(
    () => supabase.rpc('place_window_count', matchedArgs(query)),
    signal
  );
  if (error || data === null) return { status: 'error' };
  return { status: 'ok', total: Number(data) };
}

/** Ids the map leaves out, or why they could not be read. */
export type WithdrawnIdsResult =
  | { status: 'ok'; ids: string[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/**
 * Ids of the withdrawn places. The tiles still hold them until they are
 * rebuilt, so the map leaves them out.
 * @returns The ids, or why they could not be read.
 */
export async function loadWithdrawnPlaceIds(): Promise<WithdrawnIdsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase.rpc('withdrawn_place_ids');
  if (error || !Array.isArray(data)) return { status: 'error' };
  return { status: 'ok', ids: data.map(String) };
}

/**
 * Ids of the additional designations, which the places list leaves out at
 * once and tags. The map reads the role from the tiles instead.
 * @returns The ids, or why they could not be read.
 */
export async function loadDesignationIds(): Promise<WithdrawnIdsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase.rpc('additional_designation_ids');
  if (error || !Array.isArray(data)) return { status: 'error' };
  return { status: 'ok', ids: data.map(String) };
}

/** Result of reading the ecoregion colours. */
export type EcoregionColoursResult =
  | { status: 'ok'; colours: Record<string, string> }
  | { status: 'unconfigured' }
  | { status: 'error' };

/**
 * RESOLVE's colour of each published ecoregion, which the map fills it with
 * when zoomed out.
 * @returns Colours by `places.id`, or why they could not be read.
 */
export async function loadEcoregionColours(): Promise<EcoregionColoursResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase.rpc('ecoregion_colours');
  if (error || !Array.isArray(data)) return { status: 'error' };
  const colours: Record<string, string> = {};
  data.forEach((row: { id: string; colour: string }) => {
    colours[String(row.id)] = row.colour;
  });
  return { status: 'ok', colours };
}

/** Result of reading the ids the filter keeps on the map. */
export type KeptIdsResult =
  | { status: 'ok'; ids: string[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Place types and filters for the ids the map keeps. */
export interface KeptIdsQuery {
  /** Stored place types. Conservation areas when empty. */
  placeTypes: string[];
  sizeMin: number | null;
  sizeMax: number | null;
  cropMin: number;
  cropMax: number;
  /** Intact percent kept. Null or left out leaves an end open. */
  intactMin?: number | null;
  intactMax?: number | null;
  ecoregionIds: string[];
  /** Keep only places in one of these countries, by code. */
  countries?: string[];
  /** Keep only conservation areas with one of these designations. */
  designations?: string[];
  /** Keep only places with suggested photographs. Admins only. */
  photoSuggestions?: boolean;
  /** Keep only places whose boundary is in this review view. Admins only. */
  boundaryReview?: BoundaryReviewView | null;
  /** Keep only places with a proposed link of this kind. Admins only. */
  overlapReview?: OverlapReviewView | null;
}

/**
 * Ids of the places of the given types that the size, cropland, Intact,
 * ecoregion, and photo filter keeps. Search and the map view do not apply.
 * @param query - Place types and filters.
 * @param signal - Drops the read while it waits when a newer one replaces it.
 * @returns The ids, or why they could not be read.
 */
export async function loadKeptPlaceIds(
  query: KeptIdsQuery,
  signal?: AbortSignal
): Promise<KeptIdsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(
    () =>
      supabase.rpc('place_kept_ids', {
        p_place_types: query.placeTypes.length
          ? query.placeTypes
          : [PLACE_TYPE],
        p_size_min: query.sizeMin,
        p_size_max: query.sizeMax,
        p_crop_min: query.cropMin,
        p_crop_max: query.cropMax,
        ...ecoregionArgs(query.ecoregionIds),
        ...countryArgs(query.countries),
        ...designationArgs(query.designations),
        ...photoArgs(query.photoSuggestions),
        ...reviewArgs(query.boundaryReview),
        ...overlapArgs(query.overlapReview),
        ...intactArgs(query.intactMin, query.intactMax),
      }),
    signal
  );
  if (error || !Array.isArray(data)) return { status: 'error' };
  return { status: 'ok', ids: data.map(String) };
}

/** An ecoregion the filter can choose. */
export interface EcoregionName {
  id: string;
  name: string;
}

/** Result of reading the ecoregion names. */
export type EcoregionNamesResult =
  | { status: 'ok'; ecoregions: EcoregionName[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/**
 * Every listed ecoregion's id and name, by name, for the Ecoregion filter.
 * @returns The 846 ecoregions, or why they could not be read.
 */
export async function loadEcoregionNames(): Promise<EcoregionNamesResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase
    .from('listed_places')
    .select('id, name')
    .eq('place_type_id', ECOREGION_TYPE)
    .order('name')
    .range(0, 999);
  if (error || !data) return { status: 'error' };
  return { status: 'ok', ecoregions: data as EcoregionName[] };
}

/** A designation the filter can choose. */
export interface DesignationChoice {
  name: string;
  /** Listed conservation areas that have it, additional designations included. */
  count: number;
}

/** Result of reading the designations the filter can choose. */
export type DesignationChoicesResult =
  | { status: 'ok'; designations: DesignationChoice[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/**
 * The designations of the listed conservation areas, most common first, for the
 * Designation filter. Spellings that differ only in capitals are one.
 * @param countries - Country codes. Every country when empty.
 * @returns The designations, or why they could not be read.
 */
export async function loadDesignationChoices(
  countries: string[]
): Promise<DesignationChoicesResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(() =>
    supabase.rpc('filter_designations', countryArgs(countries)).range(0, 999)
  );
  if (error || !Array.isArray(data)) return { status: 'error' };
  return {
    status: 'ok',
    designations: (
      data as { designation: string; place_count: number | string }[]
    ).map(row => ({ name: row.designation, count: Number(row.place_count) })),
  };
}

/**
 * Size range and histogram counts for the filter charts.
 * @param placeTypes - Stored place types. Conservation areas when left out.
 * @param filter - The chosen ecoregions, countries, and designations.
 * @param filter.ecoregionIds - Chosen ecoregions, when any apply.
 * @param filter.countries - Chosen country codes, when any apply.
 * @param filter.designations - Chosen designations, when any apply.
 * @returns The stored distribution, or why it could not be loaded.
 */
export async function loadPilotPlaceFilterStats(
  placeTypes: string[] = [PLACE_TYPE],
  filter: {
    ecoregionIds?: string[];
    countries?: string[];
    designations?: string[];
  } = {}
): Promise<PlaceFilterStatsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(() =>
    supabase.rpc('place_filter_stats', {
      p_place_types: placeTypes,
      ...ecoregionArgs(filter.ecoregionIds),
      ...countryArgs(filter.countries),
      ...designationArgs(filter.designations),
    })
  );
  if (error || !data?.[0]) return { status: 'error' };
  const row = data[0] as {
    place_count: number | string;
    size_min: number | null;
    size_max: number | null;
    size_bins: number[];
    cropland_bins: number[];
    intact_bins?: number[];
  };
  const sizeMin = row.size_min;
  const sizeMax = row.size_max;
  return {
    status: 'ok',
    stats: {
      placeCount: Number(row.place_count),
      sizeFull:
        sizeMin != null && sizeMax != null ? [sizeMin, sizeMax] : [1, 1],
      sizeBins: row.size_bins ?? [],
      croplandBins: row.cropland_bins ?? [],
      intactBins: row.intact_bins ?? [],
    },
  };
}

/**
 * One published place and its preferred 2024 cropland figures. A place that was
 * merged into another opens the place it was merged into, whose id differs.
 * @param id - `places.id`.
 * @returns The place, or why it could not be opened.
 */
export async function loadPilotPlace(id: string): Promise<PlaceLoadResult> {
  if (!PLACE_ID.test(id)) return { status: 'missing' };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };

  let { data: place, error } = await supabase
    .from('place_summaries')
    .select(PLACE_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) return { status: 'error' };
  if (!place) {
    const { data: keptId, error: mergedError } = await supabase.rpc(
      'place_merged_into',
      { p_id: id }
    );
    if (mergedError) return { status: 'error' };
    if (typeof keptId !== 'string' || keptId === id)
      return { status: 'missing' };
    ({ data: place, error } = await supabase
      .from('place_summaries')
      .select(PLACE_COLUMNS)
      .eq('id', keptId)
      .maybeSingle());
    if (error) return { status: 'error' };
    if (!place) return { status: 'missing' };
  }

  return {
    status: 'ok',
    place: {
      id: place.id,
      name: place.name,
      placeTypeId: place.place_type_id,
      designation: place.designation,
      iso3: place.iso3,
      areaKm2: place.area_km2,
      siteId: place.site_id,
      releaseMonth: place.release_month,
      sourceName: place.source_name,
      citation: place.citation,
      tagline: place.tagline,
      description: place.description,
      source: {
        name: place.source_place_name,
        designation: place.source_designation,
        iso3: place.source_iso3,
      },
    },
  };
}

/**
 * Set or reset curated fields of one place. Admins only: the database checks the role.
 * @param id - `places.id`.
 * @param values - Only the fields to change. Null or blank resets a field.
 * @returns The stored curated values, or why they could not be saved.
 */
export async function curatePlace(
  id: string,
  values: Partial<PlaceCuration>
): Promise<CuratePlaceResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase.rpc('curate_place', {
    p_place_id: id,
    p_values: values,
  });
  if (error) return { status: 'error', message: error.message };
  const row = (Array.isArray(data) ? data[0] : data) as
    (PlaceCuration & { place_id: string | null }) | null;
  if (!row || !row.place_id) return { status: 'ok', curation: null };
  return {
    status: 'ok',
    curation: {
      display_name: row.display_name,
      tagline: row.tagline,
      description: row.description,
      designation: row.designation,
      iso3: row.iso3,
    },
  };
}

let designations: Promise<string[]> | null = null;

/**
 * Designations published places show, most used first, for edit mode to suggest.
 * Read once. A failed read is tried again next time.
 * @returns The designations, or an empty list when they could not be read.
 */
export function loadDesignations(): Promise<string[]> {
  if (designations) return designations;
  const supabase = placesClient();
  if (!supabase) return Promise.resolve([]);
  const read = (async () => {
    const { data, error } = await supabase.rpc('place_designations');
    if (error || !Array.isArray(data)) {
      designations = null;
      return [];
    }
    return (data as { designation: string }[]).map(row => row.designation);
  })();
  designations = read;
  return read;
}

/**
 * The curated values stored for one place, for edit mode.
 * @param id - `places.id`.
 * @returns The values, null when none are stored, or why they could not be read.
 */
export async function loadPlaceCuration(
  id: string
): Promise<CuratePlaceResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase
    .from('place_curations')
    .select('display_name, tagline, description, designation, iso3')
    .eq('place_id', id)
    .maybeSingle();
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok', curation: (data as PlaceCuration | null) ?? null };
}

/**
 * The place as shown once curated values are applied over its source values.
 * @param place - The place as loaded.
 * @param curation - The stored curated values, or null when none are set.
 * @returns The place with its shown values replaced.
 */
export function applyCuration(
  place: PlaceDetail,
  curation: PlaceCuration | null
): PlaceDetail {
  return {
    ...place,
    name: curation?.display_name ?? place.source.name,
    designation: curation?.designation ?? place.source.designation,
    iso3: curation?.iso3?.join(';') ?? place.source.iso3,
    tagline: curation?.tagline ?? null,
    description: curation?.description ?? null,
  };
}

/** Badge order: the three with their own buttons, then the regional ones. */
const RECOGNITION_ORDER = [
  'world_heritage_site',
  'ramsar_site',
  'biosphere_reserve',
  'natura_2000_site',
  'emerald_site',
  'other_recognition',
];

/**
 * The published recognitions with a confirmed, unretired `recognises` link
 * to a place, ordered by type and then name. A recognition itself has none.
 * @param id - `places.id` of the recognised place.
 * @returns The recognitions, or why they could not be read.
 */
export async function loadPlaceRecognitions(
  id: string
): Promise<PlaceRecognitionsResult> {
  if (!PLACE_ID.test(id)) return { status: 'ok', recognitions: [] };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data: links, error } = await supabase
    .from('place_relationships')
    .select('subject_place_id')
    .eq('object_place_id', id)
    .eq('relationship_type_id', 'recognises')
    .eq('status', 'confirmed')
    .is('retired_at', null);
  if (error) return { status: 'error' };
  const ids = [
    ...new Set(
      ((links as { subject_place_id: string }[] | null) ?? []).map(
        link => link.subject_place_id
      )
    ),
  ];
  if (ids.length === 0) return { status: 'ok', recognitions: [] };
  const { data: rows, error: rowsError } = await supabase
    .from('place_summaries')
    .select('id, name, place_type_id')
    .in('id', ids);
  if (rowsError) return { status: 'error' };
  const rank = (type: string) => {
    const index = RECOGNITION_ORDER.indexOf(type);
    return index === -1 ? RECOGNITION_ORDER.length : index;
  };
  const recognitions = (
    (rows as { id: string; name: string; place_type_id: string }[] | null) ?? []
  )
    .map(row => ({
      id: row.id,
      name: row.name,
      placeTypeId: row.place_type_id,
    }))
    .sort(
      (a, b) =>
        rank(a.placeTypeId) - rank(b.placeTypeId) ||
        a.name.localeCompare(b.name)
    );
  return { status: 'ok', recognitions };
}

/** Ids per `place_summaries` read, so the request address stays short. */
const LINKED_CHUNK = 150;

/** Rows per `place_relationships` read, the API's row limit. */
const LINK_PAGE = 1000;

/** Status of a link. `retired` is a link whose `retired_at` is set. */
export type LinkStatus = 'proposed' | 'confirmed' | 'rejected' | 'retired';

/** One way to link this place to another, read from this place's side. */
export interface LinkChoice {
  /** `place_relationship_types.id`. */
  typeId: string;
  /** This place is the subject. */
  outward: boolean;
  label: string;
  /**
   * An overlap that also makes one end an additional designation: this
   * place (`open`) or the chosen one (`other`). Both must be conservation areas.
   */
  designation?: 'open' | 'other';
}

/**
 * The link types an admin adds, from this place's side. The labels are
 * `label` and `inverse_label` in `place_relationship_types`.
 */
export const LINK_CHOICES: LinkChoice[] = [
  { typeId: 'recognises', outward: true, label: 'Recognises' },
  { typeId: 'recognises', outward: false, label: 'Recognised by' },
  { typeId: 'overlaps', outward: true, label: 'Overlaps' },
  {
    typeId: 'overlaps',
    outward: true,
    label: 'Is an additional designation of',
    designation: 'open',
  },
  {
    typeId: 'overlaps',
    outward: true,
    label: 'Has additional designation',
    designation: 'other',
  },
  { typeId: 'located_in', outward: true, label: 'Located in' },
  { typeId: 'located_in', outward: false, label: 'Contains' },
  { typeId: 'part_of', outward: true, label: 'Part of' },
  { typeId: 'part_of', outward: false, label: 'Has part' },
];

/**
 * How a link reads from this place's side.
 * @param typeId - `place_relationship_types.id`.
 * @param outward - This place is the subject.
 * @returns The label, such as `Contains`.
 */
export function linkLabel(typeId: string, outward: boolean): string {
  const choice =
    LINK_CHOICES.find(
      item =>
        item.typeId === typeId &&
        (item.outward === outward || item.typeId === 'overlaps')
    ) ?? null;
  return choice?.label ?? typeId;
}

/**
 * What a conservation area is on the map: a management unit, or another legal
 * status on ground that has a unit.
 */
export type AreaRole = 'management_unit' | 'additional_designation';

/** The Related group of the designations on a unit. */
export const DESIGNATIONS_LABEL = 'Additional designations';
/** The Related group of the units an additional designation sits on. */
export const DESIGNATION_OF_LABEL = 'Additional designation of';

/**
 * The Related group a link belongs to. A confirmed overlap between a unit and
 * an additional designation has a group of its own.
 * @param link - A link of one place.
 * @returns The group's label.
 */
function groupLabel(link: PlaceLink): string {
  if (link.typeId === 'overlaps' && link.status === 'confirmed') {
    const roles = `${link.ownRole}/${link.otherRole}`;
    if (roles === 'management_unit/additional_designation')
      return DESIGNATIONS_LABEL;
    if (roles === 'additional_designation/management_unit')
      return DESIGNATION_OF_LABEL;
  }
  return linkLabel(link.typeId, link.outward);
}

/** Related tab groups, read from this place's side, in this order. */
export const RELATED_ORDER = [
  DESIGNATION_OF_LABEL,
  DESIGNATIONS_LABEL,
  'Recognised by',
  'Recognises',
  'Located in',
  'Contains',
  'Part of',
  'Has part',
  'Overlaps',
];

/**
 * Group links by their label from this place's side, in `RELATED_ORDER`, each
 * group largest place first.
 * @param links - Links of one place.
 * @returns The groups, each with its label and links.
 */
export function groupByRelationship(
  links: PlaceLink[]
): { label: string; links: PlaceLink[] }[] {
  const groups = new Map<string, PlaceLink[]>();
  for (const link of links) {
    const label = groupLabel(link);
    groups.set(label, [...(groups.get(label) ?? []), link]);
  }
  const rank = (label: string) => {
    const index = RELATED_ORDER.indexOf(label);
    return index === -1 ? RELATED_ORDER.length : index;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
    .map(([label, items]) => ({ label, links: [...items].sort(largestFirst) }));
}

/** Sort links by the other place's area, largest first, then by name. */
export function largestFirst(a: PlaceLink, b: PlaceLink): number {
  return (
    (b.otherAreaKm2 ?? -1) - (a.otherAreaKm2 ?? -1) ||
    (a.otherName ?? '').localeCompare(b.otherName ?? '')
  );
}

/** A link between this place and another, from this place's side. */
export interface PlaceLink {
  id: string;
  typeId: string;
  /** This place is the subject. */
  outward: boolean;
  otherId: string;
  /** Null when the other place is not published. */
  otherName: string | null;
  otherTypeId: string | null;
  /** The other place's countries joined by `;`, for its card. */
  otherIso3: string | null;
  /** The other place's area, for its card. */
  otherAreaKm2: number | null;
  /** The other place's designation, for its card in the designation groups. */
  otherDesignation: string | null;
  /** The role of each end. Null when it is not a conservation area. */
  otherRole: AreaRole | null;
  ownRole: AreaRole | null;
  origin: 'manual' | 'imported' | 'derived';
  status: LinkStatus;
  /** Derived links: the share of this place inside the other. */
  coverage: number | null;
  /** Derived links: the share of the other place inside this one. */
  otherCoverage: number | null;
}

/** Result of reading a place's links. */
export type PlaceLinksResult =
  | { status: 'ok'; links: PlaceLink[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

/** Result of setting a link's status. */
export type SetLinkResult =
  | { status: 'ok' }
  | { status: 'unconfigured' }
  | { status: 'error'; message: string };

/** Result of the place search in the add-link form. */
export type PlaceSearchResult =
  | { status: 'ok'; places: PlaceSummary[] }
  | { status: 'unconfigured' }
  | { status: 'error' };

interface LinkRow {
  id: string;
  subject_place_id: string;
  relationship_type_id: string;
  object_place_id: string;
  origin: PlaceLink['origin'];
  status: Exclude<LinkStatus, 'retired'>;
  subject_coverage: number | null;
  object_coverage: number | null;
  retired_at: string | null;
}

/**
 * Every link the reader may see with the place as subject or object. A visitor
 * sees confirmed links only. An admin sees every link, retired ones too.
 * @param id - `places.id`.
 * @param confirmedOnly - Only active confirmed links, for view mode.
 * @returns The links ordered by the other place's name, or why they could not be read.
 */
export async function loadPlaceLinks(
  id: string,
  confirmedOnly = false
): Promise<PlaceLinksResult> {
  if (!PLACE_ID.test(id)) return { status: 'ok', links: [] };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const rows: LinkRow[] = [];
  for (const side of ['subject_place_id', 'object_place_id'] as const) {
    for (let from = 0; ; from += LINK_PAGE) {
      let call = supabase
        .from('place_relationships')
        .select(
          'id, subject_place_id, relationship_type_id, object_place_id, origin, status, subject_coverage, object_coverage, retired_at'
        )
        .eq(side, id);
      if (confirmedOnly)
        call = call.eq('status', 'confirmed').is('retired_at', null);
      const { data, error } = await call
        .order('id')
        .range(from, from + LINK_PAGE - 1);
      if (error) return { status: 'error' };
      const page = (data as LinkRow[] | null) ?? [];
      rows.push(...page);
      if (page.length < LINK_PAGE) break;
    }
  }
  const links = rows.map(row => {
    const outward = row.subject_place_id === id;
    return {
      id: row.id,
      typeId: row.relationship_type_id,
      outward,
      otherId: outward ? row.object_place_id : row.subject_place_id,
      otherName: null as string | null,
      otherTypeId: null as string | null,
      otherIso3: null as string | null,
      otherAreaKm2: null as number | null,
      otherDesignation: null as string | null,
      otherRole: null as AreaRole | null,
      ownRole: null as AreaRole | null,
      origin: row.origin,
      status: (row.retired_at ? 'retired' : row.status) as LinkStatus,
      coverage: outward ? row.subject_coverage : row.object_coverage,
      otherCoverage: outward ? row.object_coverage : row.subject_coverage,
    };
  });
  if (!links.length) return { status: 'ok', links };
  // This place too, for its own role.
  const ids = [...new Set([id, ...links.map(link => link.otherId)])];
  const chunks: string[][] = [];
  for (let start = 0; start < ids.length; start += LINKED_CHUNK)
    chunks.push(ids.slice(start, start + LINKED_CHUNK));
  const reads = await Promise.all(
    chunks.map(chunk =>
      supabase
        .from('place_summaries')
        .select(
          'id, name, place_type_id, iso3, area_km2, designation, area_role'
        )
        .in('id', chunk)
    )
  );
  if (reads.some(read => read.error)) return { status: 'error' };
  const names = new Map(
    reads
      .flatMap(
        read =>
          (read.data as {
            id: string;
            name: string;
            place_type_id: string;
            iso3: string | null;
            area_km2: number | null;
            designation: string | null;
            area_role: AreaRole | null;
          }[]) ?? []
      )
      .map(row => [row.id, row])
  );
  for (const link of links) {
    const other = names.get(link.otherId);
    link.otherName = other?.name ?? null;
    link.otherTypeId = other?.place_type_id ?? null;
    link.otherIso3 = other?.iso3 ?? null;
    link.otherAreaKm2 = other?.area_km2 ?? null;
    link.otherDesignation = other?.designation ?? null;
    link.otherRole = other?.area_role ?? null;
    link.ownRole = names.get(id)?.area_role ?? null;
  }
  links.sort((a, b) =>
    (a.otherName ?? '\uffff').localeCompare(b.otherName ?? '\uffff')
  );
  return { status: 'ok', links };
}

/**
 * Every active confirmed link to a published place, for the Related tab,
 * largest place first. One UNESCO-MAB site has over a thousand.
 * @param id - `places.id`.
 * @returns The links with the other place's card values, or why they could not be read.
 */
export async function loadRelatedPlaces(id: string): Promise<PlaceLinksResult> {
  const read = await loadPlaceLinks(id, true);
  if (read.status !== 'ok') return read;
  return {
    status: 'ok',
    links: read.links
      .filter(link => link.otherName !== null)
      .sort(largestFirst),
  };
}

/**
 * Confirm, reject, or retire a link, or add a manual one. Admins only: the
 * database checks the role.
 * @param subjectId - `places.id` of the subject.
 * @param typeId - `place_relationship_types.id`.
 * @param objectId - `places.id` of the object.
 * @param status - The new status.
 * @returns Whether it was saved, or the database's message.
 */
export async function setPlaceRelationship(
  subjectId: string,
  typeId: string,
  objectId: string,
  status: LinkStatus
): Promise<SetLinkResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { error } = await supabase.rpc('set_place_relationship', {
    p_subject_place_id: subjectId,
    p_relationship_type_id: typeId,
    p_object_place_id: objectId,
    p_status: status,
  });
  if (error) return { status: 'error', message: error.message };
  return { status: 'ok' };
}

/** Places the add-link search offers at once. */
export const PLACE_SEARCH_LIMIT = 8;

/**
 * Published places of any type whose shown or source name contains the text,
 * largest first.
 * @param text - What was typed.
 * @param signal - Cancels the request when a newer one replaces it.
 * @returns Up to `PLACE_SEARCH_LIMIT` places, or why they could not be read.
 */
export async function searchPlaces(
  text: string,
  signal?: AbortSignal
): Promise<PlaceSearchResult> {
  const needle = text.trim();
  if (!needle) return { status: 'ok', places: [] };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const escaped = needle.replace(/[\\%_]/g, match => `\\${match}`);
  // Quoted, so a comma or bracket in the search does not split the `or` filter.
  const pattern = `"${`%${escaped}%`.replace(/["\\]/g, match => `\\${match}`)}"`;
  const call = supabase
    .from('place_summaries')
    .select('id, name, designation, iso3, area_km2, place_type_id')
    .or(`name.ilike.${pattern},source_place_name.ilike.${pattern}`)
    .order('area_km2', { ascending: false, nullsFirst: false })
    .order('name')
    .limit(PLACE_SEARCH_LIMIT);
  const { data, error } = await (signal ? call.abortSignal(signal) : call);
  if (error || !data) return { status: 'error' };
  return {
    status: 'ok',
    places: (data as Omit<PlaceSummary, 'cropland_percent'>[]).map(row => ({
      ...row,
      cropland_percent: null,
    })),
  };
}

/**
 * West, south, east, north of one place, so the map can move to it.
 * The boundary itself comes from the tiles. The shape is never downloaded.
 * @param id - `places.id`.
 * @returns The extent, or why it could not be found.
 */
export async function loadPlaceBounds(id: string): Promise<PlaceBoundsResult> {
  if (!PLACE_ID.test(id)) return { status: 'missing' };
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase.rpc('place_bounds', { p_id: id });
  if (error || !data) return { status: 'error' };
  const row = (
    data as {
      west: number;
      south: number;
      east: number;
      north: number;
    }[]
  )[0];
  if (!row) return { status: 'missing' };
  return {
    status: 'ok',
    bounds: [row.west, row.south, row.east, row.north],
  };
}

/**
 * West, south, east, north around the listed places of the given types that
 * the filter keeps, so the map can fit them.
 * @param query - The listed types and the applied filter.
 * @param query.placeTypes - Stored place types.
 * @param query.sizeMin - Smallest kept size, in km², or null.
 * @param query.sizeMax - Largest kept size, in km², or null.
 * @param query.ecoregionIds - Chosen ecoregions, when any apply.
 * @param query.countries - Chosen country codes, when any apply.
 * @param query.designations - Chosen designations, when any apply.
 * @param query.photoSuggestions - Keep only places with suggested photographs.
 * @param query.boundaryReview - Keep only places whose boundary is in this review view.
 * @param query.overlapReview - Keep only places with a proposed link of this kind.
 * @param query.intactMin - Lowest Intact percent kept, or null.
 * @param query.intactMax - Highest Intact percent kept, or null.
 * @param signal - Drops the read while it waits when a newer one replaces it.
 * @returns The extent, `missing` when no place is kept, or why it could not be read.
 */
export async function loadPlaceExtent(
  query: {
    placeTypes: string[];
    sizeMin: number | null;
    sizeMax: number | null;
    ecoregionIds: string[];
    countries?: string[];
    designations?: string[];
    photoSuggestions?: boolean;
    boundaryReview?: BoundaryReviewView | null;
    overlapReview?: OverlapReviewView | null;
    intactMin?: number | null;
    intactMax?: number | null;
  },
  signal?: AbortSignal
): Promise<PlaceBoundsResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await listRead(
    () =>
      supabase.rpc('place_extent', {
        p_place_types: query.placeTypes,
        p_size_min: query.sizeMin,
        p_size_max: query.sizeMax,
        ...ecoregionArgs(query.ecoregionIds),
        ...countryArgs(query.countries),
        ...designationArgs(query.designations),
        ...photoArgs(query.photoSuggestions),
        ...reviewArgs(query.boundaryReview),
        ...overlapArgs(query.overlapReview),
        ...intactArgs(query.intactMin, query.intactMax),
      }),
    signal
  );
  if (error || !data) return { status: 'error' };
  const row = (
    data as {
      west: number;
      south: number;
      east: number;
      north: number;
    }[]
  )[0];
  if (!row) return { status: 'missing' };
  return {
    status: 'ok',
    bounds: [row.west, row.south, row.east, row.north],
  };
}

/**
 * WDPCA release month of the stored conservation areas, for the map notice.
 * @returns The month, or why it could not be read.
 */
export async function loadPlaceRelease(): Promise<PlaceReleaseResult> {
  const supabase = placesClient();
  if (!supabase) return { status: 'unconfigured' };
  const { data, error } = await supabase
    .from('place_summaries')
    .select('release_month')
    .eq('place_type_id', PLACE_TYPE)
    .limit(1)
    .maybeSingle();
  if (error) return { status: 'error' };
  return { status: 'ok', releaseMonth: data?.release_month ?? null };
}

/** Names already read for the map's tooltip, by place id. */
const placeNames = new Map<string, string | null>();

/**
 * A place's name, for the tooltip over the map. Each name is read once.
 * @param id - `places.id`.
 * @returns The name, or null when it cannot be read.
 */
export async function loadPlaceName(id: string): Promise<string | null> {
  if (placeNames.has(id)) return placeNames.get(id) ?? null;
  if (!PLACE_ID.test(id)) return null;
  const supabase = placesClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('place_summaries')
    .select('name')
    .eq('id', id)
    .maybeSingle();
  if (error) return null;
  const name = (data as { name: string } | null)?.name ?? null;
  placeNames.set(id, name);
  return name;
}
