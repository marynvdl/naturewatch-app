import { supabaseClient } from '@/plugins/supabase';
import { countryName } from '@/places/display';
import { webUrl } from './featureLayers';

/** One row of the `dams` table, with the source of its year. */
export interface DamRow {
  name: string | null;
  other_names: string[];
  river: string | null;
  iso3: string | null;
  since: number | null;
  before_year: number | null;
  year_url: string | null;
  barrier: string;
  height_m: number | null;
  capacity_mcm: number | null;
  power_mw: number | null;
  main_use: string | null;
  operator: string | null;
  owner: string | null;
  wikipedia: string | null;
  sources: { title: string; url: string | null } | null;
}

/** What is known of a dam's row: on its way, read, not in the table, or not read. */
export type DamRecord =
  | { status: 'loading' }
  | { status: 'ok'; row: DamRow }
  | { status: 'none' }
  | { status: 'error' };

const COLUMNS =
  'name, other_names, river, iso3, since, before_year, year_url, barrier, height_m, capacity_mcm, power_mw, main_use, operator, owner, wikipedia, sources(title, url)';

/** Other names a card shows. */
const MAX_OTHER_NAMES = 3;

/** Rows read in this session, by dam_id. */
const records = new Map<string, DamRecord>();

/**
 * The record of a dam before any request: from the session, or none when the
 * tile says the dam has no row.
 * @param properties - The clicked feature's properties.
 * @param edited - Whether the dam has an approved edit, which gives it a row the tile does not know of.
 */
export function knownDam(
  properties: Record<string, unknown>,
  edited = false
): DamRecord {
  if (!properties.named && !edited) return { status: 'none' };
  return records.get(String(properties.dam_id)) ?? { status: 'loading' };
}

/**
 * Read one dam. A read that fails is not kept, so the next click asks again.
 * @param damId - `dams.dam_id`.
 */
export async function loadDam(damId: string): Promise<DamRecord> {
  const supabase = supabaseClient();
  if (!supabase) return { status: 'error' };
  const { data, error } = await supabase
    .from('dams')
    .select(COLUMNS)
    .eq('dam_id', damId)
    .maybeSingle();
  if (error) return { status: 'error' };
  const record: DamRecord = data
    ? { status: 'ok', row: data as unknown as DamRow }
    : { status: 'none' };
  records.set(damId, record);
  return record;
}

/** Forget the rows read, for tests. */
export function clearDams() {
  records.clear();
}

/** Main uses a register writes in its own language. */
const USES: Record<string, string> = { kraftproduksjon: 'Hydroelectric' };

/** A main use with one capital, since each source writes its own way. */
function mainUse(use: string | null): string | null {
  const lower = use?.trim().toLowerCase();
  if (!lower) return null;
  return USES[lower] ?? lower[0].toUpperCase() + lower.slice(1);
}

/** When the dam was built, in words. Nothing while a year may still arrive. */
function built(since: unknown, record: DamRecord): string | null {
  const before = record.status === 'ok' ? record.row.before_year : null;
  if (since) return String(since);
  if (before) return `Before ${before}`;
  return record.status === 'ok' || record.status === 'none'
    ? 'Not dated'
    : null;
}

/**
 * The card properties of a dam: what its tile feature carries, with its row
 * over it once read. A dam's dot, wall and reservoir give the same card.
 * @param properties - The clicked feature's properties.
 * @param record - What is known of the row.
 */
export function damProperties(
  properties: Record<string, unknown>,
  record: DamRecord
): Record<string, unknown> {
  const row = record.status === 'ok' ? record.row : null;
  const settled = record.status === 'ok' || record.status === 'none';
  return {
    name: row?.name ?? (settled ? 'Unnamed dam' : 'Dam'),
    built: built(row ? row.since : properties.since, record),
    year_source: row?.sources?.title,
    // Some registers have no page per dam, and a few stored links are broken.
    year_link: damPage(row?.year_url) ?? row?.sources?.url,
    barrier: row?.barrier ?? properties.barrier,
    // One stored entry may hold several names.
    other_names: row?.other_names
      .flatMap(name => name.split(/[,;]\s*/))
      .filter(Boolean)
      .slice(0, MAX_OTHER_NAMES)
      .join(', '),
    river: row?.river,
    country: row?.iso3 ? countryName(row.iso3) : null,
    height_m: row?.height_m,
    capacity_mcm: row?.capacity_mcm,
    area_km2: Number(properties.area_km2) > 0 ? properties.area_km2 : null,
    power_mw: row?.power_mw,
    main_use: mainUse(row?.main_use ?? null),
    operator: row?.operator,
    owner: row?.owner,
    osm_id: String(properties.dam_id ?? '').replace(/^osm:/, ''),
  };
}

/** The dam's page in its year source, or null when the link is not whole, such as one without a dam id. */
function damPage(url: string | null | undefined): string | null {
  const whole = webUrl(url);
  return whole && !whole.includes('/system//') ? whole : null;
}
