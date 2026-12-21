import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type * as mapboxgl from 'mapbox-gl';
import { catalog, buildMapLayers } from '..';
import {
  clearDams,
  damProperties,
  knownDam,
  loadDam,
  type DamRecord,
  type DamRow,
} from '../dams';
import { featureCard, featureLayerSpecs } from '../featureLayers';
import { useFeatureCard } from '../useFeatureCard';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import useDamEditsStore from '@/store/DamEditsStore';

interface Answer {
  data: unknown;
  error: unknown;
}
const asked: string[] = [];
let answer: (damId: string) => Promise<Answer>;
let approved: unknown = [];

vi.mock('@/plugins/supabase', () => ({
  supabaseClient: () => ({
    rpc: async () => ({ data: approved, error: null }),
    from: () => ({
      select: () => ({
        eq: (_: string, damId: string) => ({
          maybeSingle: () => {
            asked.push(damId);
            return answer(damId);
          },
        }),
      }),
    }),
  }),
}));

const row: DamRow = {
  name: 'Gariep Dam',
  other_names: ['Hendrik Verwoerd Dam, B', 'C', 'D'],
  river: 'Orange River',
  iso3: 'ZAF',
  since: 1971,
  before_year: null,
  year_url: null,
  barrier: 'full',
  height_m: 88,
  capacity_mcm: 5340.5,
  power_mw: null,
  main_use: 'WATER Supply',
  operator: null,
  owner: 'Department of Water and Sanitation',
  wikipedia: 'https://en.wikipedia.org/wiki/Gariep_Dam',
  sources: { title: 'List of Registered Dams', url: 'https://example.com/za' },
};
const parts = catalog.layers.find(layer => layer.id === 'water')!.tiles
  .features!;
const [dams] = parts;
const tile = { dam_id: 'gdw:7', named: true, barrier: 'full', since: 1971 };
const card = (
  properties: Record<string, unknown>,
  record: DamRecord = { status: 'ok', row }
) => featureCard(dams, damProperties(properties, record));
const shown = (
  label: string,
  properties: Record<string, unknown>,
  record?: DamRecord
) => card(properties, record).rows.find(entry => entry.label === label);
const ok = (changes: Partial<DamRow>): DamRecord => ({
  status: 'ok',
  row: { ...row, ...changes },
});

beforeEach(() => {
  clearDams();
  asked.length = 0;
  approved = [];
  answer = async () => ({ data: row, error: null });
});

describe('the card of a dam', () => {
  it('shows the row with the year source linked', () => {
    expect(card({ ...tile, area_km2: 352.1 })).toEqual({
      title: 'Gariep Dam',
      rows: [
        { label: 'Built', value: '1971' },
        {
          label: 'Year source',
          value: 'List of Registered Dams',
          url: 'https://example.com/za',
        },
        { label: 'River barrier', value: 'Full: blocks the river' },
        { label: 'Other names', value: 'Hendrik Verwoerd Dam, B, C' },
        { label: 'River', value: 'Orange River' },
        { label: 'Country', value: 'South Africa' },
        { label: 'Height', value: '88 m' },
        { label: 'Capacity', value: '5,341 million m³' },
        { label: 'Reservoir area', value: '352 km²' },
        { label: 'Main use', value: 'Water supply' },
        { label: 'Owner', value: 'Department of Water and Sanitation' },
      ],
      osmUrl: null,
    });
  });

  it('says when the dam was built in each way', () => {
    const undated = { dam_id: 'gdw:7', named: true, barrier: 'full' };
    expect(shown('Built', undated, ok({ since: 1937 }))?.value).toBe('1937');
    expect(
      shown('Built', undated, ok({ since: null, before_year: 1985 }))?.value
    ).toBe('Before 1985');
    expect(shown('Built', undated, ok({ since: null }))?.value).toBe(
      'Not dated'
    );
    // While the row is on its way, or cannot be read, a missing year is not claimed
    expect(shown('Built', undated, { status: 'loading' })).toBeUndefined();
    expect(shown('Built', undated, { status: 'error' })).toBeUndefined();
    expect(shown('Built', tile, { status: 'error' })?.value).toBe('1971');
  });

  it('puts each barrier in plain words', () => {
    const words = ['full', 'partial', 'offstream', 'unknown'].map(
      barrier => shown('River barrier', tile, ok({ barrier }))?.value
    );
    expect(words).toEqual([
      'Full: blocks the river',
      'Partial: the river flows past',
      'None: off the river',
      'Not known',
    ]);
  });

  it('links the dam page, and the source where that link is broken', () => {
    const link = (url: string | null) =>
      shown('Year source', tile, ok({ ['year_url']: url }))?.url;
    const page = 'https://nid.sec.usace.army.mil/#/dams/system/CA1/summary';
    expect(link(page)).toBe(page);
    [
      'https://nid.sec.usace.army.mil/#/dams/system//summary',
      'https://nid.sec.usace.army.mil/#/dams/system/WY12080 /summary',
      'Annual report 1992',
      null,
    ].forEach(url => expect(link(url)).toBe('https://example.com/za'));
  });

  it('shows a dam without a row from its tile, linked to OpenStreetMap', () => {
    const properties = {
      dam_id: 'osm:w123',
      named: false,
      barrier: 'unknown',
      area_km2: 0.0163,
    };
    expect(knownDam(properties)).toEqual({ status: 'none' });
    expect(card(properties, { status: 'none' })).toEqual({
      title: 'Unnamed dam',
      rows: [
        { label: 'Built', value: 'Not dated' },
        { label: 'River barrier', value: 'Not known' },
        { label: 'Reservoir area', value: '0.02 km²' },
      ],
      osmUrl: 'https://www.openstreetmap.org/way/123',
    });
  });

  it('reads the Norwegian main use', () => {
    expect(
      shown('Main use', tile, ok({ main_use: 'Kraftproduksjon' }))?.value
    ).toBe('Hydroelectric');
  });
});

describe('reading a dam', () => {
  it('keeps a row for the session, and not a failure', async () => {
    expect(knownDam(tile)).toEqual({ status: 'loading' });
    answer = async () => ({ data: null, error: { message: 'down' } });
    expect(await loadDam('gdw:7')).toEqual({ status: 'error' });
    expect(knownDam(tile)).toEqual({ status: 'loading' });
    answer = async () => ({ data: row, error: null });
    await loadDam('gdw:7');
    expect(knownDam(tile)).toEqual({ status: 'ok', row });
  });
});

describe('a click on a dam', () => {
  /** The open card after the map is clicked on a feature, by dam_id. */
  function setup() {
    setActivePinia(createPinia());
    const store = useMapLayerStore();
    store.MapLayers = buildMapLayers(catalog);
    store.MapLayers.find(layer => layer.title === 'Dams')!.visible = true;
    const base = 'Dams';
    let under: Record<string, unknown> = {};
    let onClick: (event: unknown) => void = () => undefined;
    const map = {
      on: (name: string, handler: (event: unknown) => void) => {
        if (name === 'click') onClick = handler;
      },
      getZoom: () => 5,
      // No correction outlines are drawn.
      getLayer: () => undefined,
      project: () => ({ x: 10, y: 10 }),
      unproject: () => ({ lng: 25.5, lat: -30.6 }),
      getStyle: () => ({ layers: featureLayerSpecs(base, parts, false, 1) }),
      queryRenderedFeatures: () => [
        {
          layer: { id: `${base}-features-dots` },
          sourceLayer: 'dams',
          geometry: { type: 'Point', coordinates: [0, 0] },
          properties: under,
        },
      ],
      querySourceFeatures: () => [{ properties: { area_km2: 2 } }],
    } as unknown as mapboxgl.Map;
    const open = useFeatureCard(() => map);
    open.bind(map);
    let time = 10000;
    const click = (properties: Record<string, unknown>) => {
      under = properties;
      time += 1000;
      onClick({ point: { x: 10, y: 10 }, originalEvent: { timeStamp: time } });
    };
    return { open, click };
  }
  const settle = () => new Promise(resolve => setTimeout(resolve));

  it('opens at zoom 5 at once, then fills in, and asks once', async () => {
    const { open, click } = setup();
    click(tile);
    expect(open.card.value).toMatchObject({ title: 'Dam', details: 'loading' });
    await settle();
    expect(open.card.value?.title).toBe('Gariep Dam');
    expect(open.card.value?.details).toBeUndefined();
    expect(open.card.value?.articleUrl).toBe(row.wikipedia);
    // The area comes from the dam's reservoir where the feature lacks it
    expect(open.card.value?.rows).toContainEqual({
      label: 'Reservoir area',
      value: '2 km²',
    });
    click(tile);
    expect(open.card.value?.title).toBe('Gariep Dam');
    expect(asked).toEqual(['gdw:7']);
  });

  it('closes when the timeline year moves', async () => {
    const { open, click } = setup();
    click({ dam_id: 'osm:w1', named: false, barrier: 'full' });
    expect(open.card.value).not.toBeNull();
    useTimelineStore().setActiveYear(2019);
    await nextTick();
    expect(open.card.value).toBeNull();
  });

  it('asks nothing for a dam without a row', () => {
    const { open, click } = setup();
    click({ dam_id: 'osm:w1', named: false, barrier: 'full' });
    expect(open.card.value?.title).toBe('Unnamed dam');
    expect(asked).toEqual([]);
  });

  it('gives the edit form the dam once its details are known', async () => {
    const { open, click } = setup();
    click(tile);
    expect(open.card.value?.dam).toBeUndefined();
    await settle();
    expect(open.card.value?.dam).toEqual({
      damId: 'gdw:7',
      name: 'Gariep Dam',
      since: 1971,
      barrier: 'full',
      lon: 25.5,
      lat: -30.6,
    });
  });

  it('reads the row an approved edit gave a dam, and shows a new edit in the open card', async () => {
    const { open, click } = setup();
    const bare = { dam_id: 'osm:w1', named: false, barrier: 'full' };
    click(bare);
    expect(open.card.value?.dam).toMatchObject({ name: null, since: null });
    approved = [{ dam_id: 'osm:w1', field: 'since', value: '2020' }];
    answer = async () => ({
      data: { ...row, name: null, since: 2020 },
      error: null,
    });
    await useDamEditsStore().changed();
    await settle();
    expect(asked).toEqual(['osm:w1']);
    expect(open.card.value?.title).toBe('Unnamed dam');
    expect(open.card.value?.rows[0]).toEqual({ label: 'Built', value: '2020' });
    // A closed card stays closed
    open.close();
    await useDamEditsStore().changed();
    await settle();
    expect(open.card.value).toBeNull();
  });

  it('says when the details could not be read', async () => {
    answer = () => Promise.reject(new Error('offline'));
    const { open, click } = setup();
    click(tile);
    await settle();
    expect(open.card.value).toMatchObject({ title: 'Dam', details: 'failed' });
    expect(open.card.value?.rows[0]).toEqual({ label: 'Built', value: '1971' });
  });

  it('drops a late answer for an earlier click, and for a closed card', async () => {
    const waiting = new Map<string, (value: Answer) => void>();
    answer = damId => new Promise(resolve => waiting.set(damId, resolve));
    const { open, click } = setup();
    click(tile);
    click({ ...tile, dam_id: 'gdw:8' });
    waiting.get('gdw:8')!({ data: { ...row, name: 'Second' }, error: null });
    await settle();
    waiting.get('gdw:7')!({ data: row, error: null });
    await settle();
    expect(open.card.value?.title).toBe('Second');
    click({ ...tile, dam_id: 'gdw:9' });
    open.close();
    waiting.get('gdw:9')!({ data: row, error: null });
    await settle();
    expect(open.card.value).toBeNull();
  });
});
