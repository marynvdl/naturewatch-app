import { beforeEach, describe, expect, it, vi } from 'vitest';

const mergedId = '11111111-1111-1111-1111-111111111111';
const keptId = '22222222-2222-2222-2222-222222222222';

const kept = {
  id: keptId,
  name: 'Gobiin ikh',
  designation: 'Strictly Protected Area',
  iso3: 'MNG',
  area_km2: 63884.6,
  site_id: '798',
  release_month: '2026-10-01',
  source_name: 'World Database on Protected and Conserved Areas',
  citation: 'UNEP-WCMC and IUCN (2026)',
};

const croppedId = '44444444-4444-4444-4444-444444444444';
const cropped = { ...kept, id: croppedId, name: 'Tankwa Karoo', iso3: 'ZAF' };

const ramsarId = '55555555-5555-5555-5555-555555555555';
const heritageId = '66666666-6666-6666-6666-666666666666';
const natura2000Id = '77777777-7777-7777-7777-777777777777';

// Rows by view and id. A merged place is not in place_summaries.
const rows: Record<string, Record<string, unknown>> = {
  place_summaries: {
    [keptId]: kept,
    [croppedId]: cropped,
    [ramsarId]: {
      id: ramsarId,
      name: 'Okavango Delta System',
      place_type_id: 'ramsar_site',
    },
    [heritageId]: {
      id: heritageId,
      name: 'Okavango Delta',
      place_type_id: 'world_heritage_site',
    },
    [natura2000Id]: {
      id: natura2000Id,
      name: 'Alpha',
      place_type_id: 'natura_2000_site',
    },
  },
};

// Confirmed recognises links, as anon sees them: recognition -> park.
const links = [
  [ramsarId, croppedId],
  [natura2000Id, keptId],
  [ramsarId, keptId],
  [heritageId, keptId],
].map(([subject, object], index) => ({
  id: `link-${index}`,
  subject_place_id: subject,
  relationship_type_id: 'recognises',
  object_place_id: object,
  origin: 'derived',
  status: 'confirmed',
  subject_coverage: 1,
  object_coverage: 0.8,
  retired_at: null,
}));
const linkFilters: [string, unknown][] = [];

// place_stats_preferred rows by place id.
const stats: Record<string, { stat_id: string; value: number }[]> = {
  [croppedId]: [
    { stat_id: 'crops_area', value: 12.5 },
    { stat_id: 'crops_percent', value: 0.9 },
  ],
};
const statFilters: [string, unknown][] = [];
const mergedInto: Record<string, string | null> = { [mergedId]: keptId };

const rpc = vi.fn(
  async (
    name: string,
    args?: { p_id: string }
  ): Promise<{ data: unknown; error: unknown }> => {
    if (name !== 'place_merged_into' || !args) throw new Error(name);
    return { data: mergedInto[args.p_id] ?? null, error: null };
  }
);

/**
 * A query builder that answers `.eq('id', value).maybeSingle()` from `rows`,
 * and a filtered `place_stats_preferred` read from `stats`.
 * @param table - The table or view name.
 * @returns The builder.
 */
function from(table: string) {
  let key: string | undefined;
  if (table === 'place_relationships') {
    let object: unknown;
    let subject: unknown;
    const linkBuilder = {
      select: () => linkBuilder,
      order: () => linkBuilder,
      range: () => linkBuilder,
      is: (column: string, value: unknown) => {
        linkFilters.push([column, value]);
        return linkBuilder;
      },
      eq: (column: string, value: string) => {
        linkFilters.push([column, value]);
        if (column === 'object_place_id') object = value;
        if (column === 'subject_place_id') subject = value;
        return linkBuilder;
      },
      then: (resolve: (value: unknown) => void) =>
        resolve({
          data: subject
            ? links.filter(link => link.subject_place_id === subject)
            : links.filter(link => link.object_place_id === object),
          error: null,
        }),
    };
    return linkBuilder;
  }
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      if (column === 'id' || column === 'place_id') key = value;
      if (table === 'place_stats_preferred') statFilters.push([column, value]);
      return builder;
    },
    in: (column: string, values: string[]) => {
      if (table === 'place_summaries')
        return Promise.resolve({
          data: values.map(id => rows.place_summaries[id]).filter(Boolean),
          error: null,
        });
      statFilters.push([column, values]);
      return Promise.resolve({
        data: (key && stats[key]) ?? [],
        error: null,
      });
    },
    maybeSingle: async () => ({
      data: (key && rows[table][key]) ?? null,
      error: null,
    }),
  };
  return builder;
}

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from, rpc }),
}));

describe('loadPilotPlace', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
    rpc.mockClear();
    statFilters.length = 0;
  });

  it('opens a stored place without asking where it was merged', async () => {
    const { loadPilotPlace } = await import('@/places/api');
    const result = await loadPilotPlace(keptId);
    expect(result).toMatchObject({ status: 'ok', place: { id: keptId } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('opens the place a merged place was merged into', async () => {
    const { loadPilotPlace } = await import('@/places/api');
    const result = await loadPilotPlace(mergedId);
    expect(rpc).toHaveBeenCalledWith('place_merged_into', { p_id: mergedId });
    expect(result).toMatchObject({
      status: 'ok',
      place: { id: keptId, name: 'Gobiin ikh' },
    });
  });

  it('leaves the stats to loadPlaceStats', async () => {
    const { loadPilotPlace } = await import('@/places/api');
    const result = await loadPilotPlace(croppedId);
    expect(result).toMatchObject({ status: 'ok', place: { id: croppedId } });
    expect(statFilters).toEqual([]);
  });

  it('says missing when the place is neither stored nor merged', async () => {
    const { loadPilotPlace } = await import('@/places/api');
    const result = await loadPilotPlace('33333333-3333-3333-3333-333333333333');
    expect(result).toEqual({ status: 'missing' });
  });
});

describe('loadPlaceRecognitions', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
    linkFilters.length = 0;
  });

  it('reads confirmed, unretired recognises links and orders them by type', async () => {
    const { loadPlaceRecognitions } = await import('@/places/api');
    const result = await loadPlaceRecognitions(keptId);
    expect(linkFilters).toEqual(
      expect.arrayContaining([
        ['object_place_id', keptId],
        ['relationship_type_id', 'recognises'],
        ['status', 'confirmed'],
        ['retired_at', null],
      ])
    );
    expect(result).toEqual({
      status: 'ok',
      recognitions: [
        {
          id: heritageId,
          name: 'Okavango Delta',
          placeTypeId: 'world_heritage_site',
        },
        {
          id: ramsarId,
          name: 'Okavango Delta System',
          placeTypeId: 'ramsar_site',
        },
        { id: natura2000Id, name: 'Alpha', placeTypeId: 'natura_2000_site' },
      ],
    });
  });

  it('returns none for a place without links', async () => {
    const { loadPlaceRecognitions } = await import('@/places/api');
    const result = await loadPlaceRecognitions(heritageId);
    expect(result).toEqual({ status: 'ok', recognitions: [] });
  });
});

describe('loadRelatedPlaces', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
    linkFilters.length = 0;
  });

  it('reads the parks a recognition recognises, largest first', async () => {
    const { loadRelatedPlaces } = await import('@/places/api');
    const result = await loadRelatedPlaces(ramsarId);
    expect(linkFilters).toEqual(
      expect.arrayContaining([
        ['subject_place_id', ramsarId],
        ['object_place_id', ramsarId],
        ['status', 'confirmed'],
      ])
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.links.map(link => link.otherId)).toEqual([keptId, croppedId]);
    expect(result.links[0]).toMatchObject({
      typeId: 'recognises',
      outward: true,
      otherName: 'Gobiin ikh',
      otherIso3: 'MNG',
      otherAreaKm2: 63884.6,
      coverage: 1,
    });
  });

  it("reads a park's recognitions from the object side", async () => {
    const { loadRelatedPlaces } = await import('@/places/api');
    const result = await loadRelatedPlaces(keptId);
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.links.map(link => link.otherId).sort()).toEqual(
      [heritageId, natura2000Id, ramsarId].sort()
    );
    expect(result.links.every(link => !link.outward)).toBe(true);
    expect(result.links[0].coverage).toBe(0.8);
  });
});

describe('loadEcoregionColours', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test');
    rpc.mockClear();
  });

  it('reads the colours by ecoregion id', async () => {
    rpc.mockImplementationOnce(async () => ({
      data: [
        { id: 'eco-a', colour: '#A87001' },
        { id: 'eco-b', colour: '#63CFAB' },
      ],
      error: null,
    }));
    const { loadEcoregionColours } = await import('@/places/api');
    expect(await loadEcoregionColours()).toEqual({
      status: 'ok',
      colours: { 'eco-a': '#A87001', 'eco-b': '#63CFAB' },
    });
    expect(rpc).toHaveBeenCalledWith('ecoregion_colours');
  });

  it('reports an error when the read fails', async () => {
    rpc.mockImplementationOnce(async () => ({
      data: null,
      error: { message: 'boom' },
    }));
    const { loadEcoregionColours } = await import('@/places/api');
    expect(await loadEcoregionColours()).toEqual({ status: 'error' });
  });
});

describe('the country and designation filters', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon');
    rpc.mockClear();
  });

  it('passes the choices to the reads only when there are any', async () => {
    rpc.mockImplementation(async () => ({ data: [], error: null }));
    const { loadKeptPlaceIds } = await import('../api');
    const query = {
      placeTypes: ['conservation_area'],
      sizeMin: null,
      sizeMax: null,
      cropMin: 0,
      cropMax: 100,
      ecoregionIds: [],
    };
    await loadKeptPlaceIds({
      ...query,
      countries: ['GBR'],
      designations: ['National Park'],
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'place_kept_ids',
      expect.objectContaining({
        p_iso3: ['GBR'],
        p_designations: ['National Park'],
      })
    );
    await loadKeptPlaceIds({ ...query, countries: [], designations: [] });
    const last = rpc.mock.lastCall as unknown as [string, object];
    expect(last[1]).not.toHaveProperty('p_iso3');
    expect(last[1]).not.toHaveProperty('p_designations');
  });

  it('passes only the Intact ends that are set', async () => {
    rpc.mockImplementation(async () => ({ data: [], error: null }));
    const { loadKeptPlaceIds } = await import('../api');
    const query = {
      placeTypes: ['conservation_area'],
      sizeMin: null,
      sizeMax: null,
      cropMin: 0,
      cropMax: 100,
      ecoregionIds: [],
    };
    await loadKeptPlaceIds({ ...query, intactMin: 80, intactMax: null });
    let last = rpc.mock.lastCall as unknown as [string, object];
    expect(last[1]).toHaveProperty('p_intact_min', 80);
    expect(last[1]).not.toHaveProperty('p_intact_max');
    await loadKeptPlaceIds(query);
    last = rpc.mock.lastCall as unknown as [string, object];
    expect(last[1]).not.toHaveProperty('p_intact_min');
    expect(last[1]).not.toHaveProperty('p_intact_max');
  });

  it('runs at most two list reads at once, in the order they asked', async () => {
    const pending: (() => void)[] = [];
    rpc.mockImplementation(
      () =>
        new Promise(resolve =>
          pending.push(() => resolve({ data: [], error: null }))
        )
    );
    const { loadKeptPlaceIds } = await import('../api');
    const query = {
      placeTypes: ['conservation_area'],
      sizeMin: null,
      sizeMax: null,
      cropMin: 0,
      cropMax: 100,
      ecoregionIds: [],
    };
    const reads = [10, 20, 30].map(intactMin =>
      loadKeptPlaceIds({ ...query, intactMin })
    );
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledTimes(2);
    pending.shift()!();
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    expect(rpc).toHaveBeenLastCalledWith(
      'place_kept_ids',
      expect.objectContaining({ p_intact_min: 30 })
    );
    pending.splice(0).forEach(finish => finish());
    expect(await Promise.all(reads)).toEqual([
      { status: 'ok', ids: [] },
      { status: 'ok', ids: [] },
      { status: 'ok', ids: [] },
    ]);
  });

  it('does not send a list read cancelled while it waits', async () => {
    const pending: (() => void)[] = [];
    rpc.mockImplementation(
      () =>
        new Promise(resolve =>
          pending.push(() => resolve({ data: 7, error: null }))
        )
    );
    const { loadPilotPlaceWindowCount } = await import('../api');
    const query = {
      search: '',
      searchPrefix: false,
      sizeMin: null,
      sizeMax: null,
      cropMin: 0,
      cropMax: 100,
      extent: null,
    };
    const started = [
      new AbortController(),
      new AbortController(),
      new AbortController(),
    ];
    const reads = started.map(controller =>
      loadPilotPlaceWindowCount(query, controller.signal)
    );
    await Promise.resolve();
    expect(rpc).toHaveBeenCalledTimes(2);
    // The first has started: it runs on. The third has not: it is dropped.
    started[0].abort();
    started[2].abort();
    pending.splice(0).forEach(finish => finish());
    expect(await Promise.all(reads)).toEqual([
      { status: 'ok', total: 7 },
      { status: 'ok', total: 7 },
      { status: 'error' },
    ]);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('reads the Intact percent and histogram of the list', async () => {
    const { loadPilotPlaceWindow, loadPilotPlaceFilterStats } =
      await import('../api');
    rpc.mockImplementation(async (name: string) =>
      name === 'place_window'
        ? {
            data: [
              {
                id: 'a',
                name: 'A',
                area_km2: 1,
                cropland_percent: null,
                intact_percent: 97.5,
                total_count: 2,
              },
              {
                id: 'b',
                name: 'B',
                area_km2: 1,
                cropland_percent: null,
                intact_percent: null,
                total_count: 2,
              },
            ],
            error: null,
          }
        : {
            data: [
              {
                place_count: 2,
                size_min: 1,
                size_max: 1,
                size_bins: [],
                cropland_bins: [],
                intact_bins: [1, 2],
              },
            ],
            error: null,
          }
    );
    const window = await loadPilotPlaceWindow({
      search: '',
      searchPrefix: false,
      sort: 'intact-desc',
      sizeMin: null,
      sizeMax: null,
      cropMin: 0,
      cropMax: 100,
      intactMin: 90,
      extent: null,
    });
    expect(rpc).toHaveBeenLastCalledWith(
      'place_window',
      expect.objectContaining({ p_sort: 'intact-desc', p_intact_min: 90 })
    );
    expect(
      window.status === 'ok' && window.places.map(p => p.intact_percent)
    ).toEqual([97.5, null]);
    const stats = await loadPilotPlaceFilterStats();
    expect(stats.status === 'ok' && stats.stats.intactBins).toEqual([1, 2]);
  });
});
