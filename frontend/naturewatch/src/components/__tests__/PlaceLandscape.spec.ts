import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PlaceLandscape from '@/components/PlaceLandscape.vue';
import PlaceStatsChart from '@/components/PlaceStatsChart.vue';
import type { PlaceStatRow } from '@/places/stats';

const stored: [string, number, number, string][] = [
  ['dominant_none_area', 2015, 90, 'all'],
  ['dominant_roads_area', 2015, 4, 'all'],
  ['dominant_cropland_area', 2015, 6, 'all'],
  ['dominant_none_area', 2025, 88, 'all'],
  ['dominant_roads_area', 2025, 4, 'all'],
  ['dominant_cropland_area', 2025, 8, 'all'],
  ['crops_area', 2015, 6, 'crops'],
  ['crops_area', 2024, 8, 'crops'],
  ['tree_loss_area', 2001, 0.5, 'loss'],
  ['tree_loss_area', 2020, 0.25, 'loss'],
  ['roads_track_area', 2026, 3, 'roads'],
  ['roads_main_area', 2026, 1, 'roads'],
  ['railways_working_area', 2026, 0.5, 'rail'],
  ['railways_abandoned_area', 2026, 0.25, 'rail'],
];
const rows: PlaceStatRow[] = stored.map(([statId, year, value, sproutId]) => ({
  statId,
  year,
  value,
  sproutId,
  methodId: 'area-weighted-ledger-v1',
}));

vi.mock('@/places/stats', async importOriginal => ({
  ...(await importOriginal<typeof import('@/places/stats')>()),
  loadPlaceStats: async () => ({
    status: 'ok',
    rows,
    sprouts: [
      {
        id: 'roads',
        title: 'Overture roads',
        sources: [{ title: 'OpenStreetMap', publisher: null, url: null }],
      },
    ],
  }),
}));

/**
 *
 */
async function mountTab() {
  setActivePinia(createPinia());
  const wrapper = mount(PlaceLandscape, {
    props: { placeId: 'p', areaKm2: 100 },
  });
  await flushPromises();
  return wrapper;
}

const rowNames = (wrapper: Awaited<ReturnType<typeof mountTab>>) =>
  wrapper
    .findAll('.landscape-rows > .landscape-item .landscape-press')
    .map(item => item.text());

describe('PlaceLandscape', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists Intact, then the panel categories, largest first, folded', async () => {
    const wrapper = await mountTab();
    // Crops 800 ha, Transport 475 ha (Roads 400, Railways 75), Treeloss 75 ha.
    expect(rowNames(wrapper)).toEqual([
      'Intact',
      'Crops',
      'Transport',
      'Treeloss',
    ]);
    const fold = wrapper.get('button[aria-label="Transport by layer"]');
    expect(fold.attributes('aria-expanded')).toBe('false');
    await fold.trigger('click');
    expect(rowNames(wrapper)).toEqual([
      'Intact',
      'Crops',
      'Transport',
      'Roads',
      'Railways',
      'Treeloss',
    ]);
    // Folding does not press the row.
    expect(wrapper.getComponent(PlaceStatsChart).props('focus')).toBeNull();
    expect(wrapper.find('.stats-chart-legend').exists()).toBe(false);
  });

  it('draws a row clicked anywhere alone, and all again on a second click', async () => {
    const wrapper = await mountTab();
    const chart = wrapper.getComponent(PlaceStatsChart);
    const transport = () =>
      wrapper
        .findAll('.landscape-rows > .landscape-item')
        .find(item => item.text().includes('Transport'))!;
    await transport().get('.landscape-end').trigger('click');
    expect(chart.props('focus')).toBe('roads');
    expect(transport().get('.landscape-press').attributes('aria-pressed')).toBe(
      'true'
    );
    // Crops and Treeloss are faint.
    expect(wrapper.findAll('.landscape-item.is-faint')).toHaveLength(2);
    // The name button reaches the row too, once.
    await transport().get('.landscape-press').trigger('click');
    expect(chart.props('focus')).toBeNull();
  });

  it('clears a pressed row from either view button', async () => {
    const wrapper = await mountTab();
    const chart = wrapper.getComponent(PlaceStatsChart);
    await wrapper
      .findAll('button.landscape-press')
      .find(button => button.text() === 'Crops')!
      .trigger('click');
    expect(chart.props('focus')).toBe('cropland');
    // All is already chosen; pressing it again still clears the row.
    await wrapper
      .findAll('.stats-chart-view button')
      .find(button => button.text() === 'All')!
      .trigger('click');
    expect(chart.props('focus')).toBeNull();
  });

  it('lets Intact go under Pressures only', async () => {
    const wrapper = await mountTab();
    const intact = () =>
      wrapper
        .findAll('.landscape-press')
        .find(item => item.text() === 'Intact')!;
    await intact().trigger('click');
    expect(wrapper.getComponent(PlaceStatsChart).props('focus')).toBe('intact');
    wrapper.getComponent(PlaceStatsChart).vm.$emit('update:view', 'pressures');
    await flushPromises();
    expect(wrapper.getComponent(PlaceStatsChart).props('focus')).toBeNull();
    expect(intact().element.tagName).toBe('SPAN');
  });

  it('folds the kinds under their row', async () => {
    const wrapper = await mountTab();
    await wrapper
      .get('button[aria-label="Transport by layer"]')
      .trigger('click');
    const fold = wrapper.get('button[aria-label="Railways by kind"]');
    expect(wrapper.find('.landscape-kinds').exists()).toBe(false);
    await fold.trigger('click');
    expect(fold.attributes('aria-expanded')).toBe('true');
    expect(
      wrapper.findAll('.landscape-kinds li').map(item => item.text())
    ).toEqual(['Working50 ha', 'Abandoned25 ha']);
  });

  it('puts every line on one axis, labelled 2001, 2015 and 2025', async () => {
    const wrapper = await mountTab();
    expect(
      wrapper.findAll('.landscape-axis span').map(tick => tick.text())
    ).toEqual(['2001', '2015', '2025']);
    // Tree loss starts with the axis; the others after a lead-in.
    expect(wrapper.findAll('.sparkline-lead')).toHaveLength(2);
  });

  it('gives Intact its first and latest share under its two figures', async () => {
    const wrapper = await mountTab();
    const intact = wrapper.get('.landscape-intact');
    expect(intact.get('.landscape-start .landscape-pill').text()).toBe('90.0%');
    expect(intact.get('.landscape-end .landscape-pill').text()).toBe('88.0%');
  });

  it('ends the table with the citation', async () => {
    setActivePinia(createPinia());
    const wrapper = mount(PlaceLandscape, {
      props: { placeId: 'p', areaKm2: 100, source: 'WDPCA October 2026' },
    });
    await flushPromises();
    expect(wrapper.get('.landscape-scroll .landscape-citation').text()).toBe(
      'WDPCA October 2026'
    );
  });

  it('offers to copy a figure from its right-click menu', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const wrapper = await mountTab();
    const figure = wrapper
      .findAll('.landscape-rows > .landscape-item')
      .find(item => item.text().includes('Transport'))!
      .get('.landscape-end .landscape-figure');
    await figure.trigger('pointerdown', { button: 2 });
    await figure.trigger('contextmenu');
    await flushPromises();
    const item = document.body.querySelector<HTMLElement>(
      '.landscape-menu-item'
    );
    expect(item?.textContent).toContain('Copy 475');
    item!.click();
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith('475');
    expect(wrapper.get('.landscape-copied').text()).toBe('Copied 475');
    wrapper.unmount();
  });

  it('opens no menu away from a figure', async () => {
    const wrapper = await mountTab();
    const name = wrapper.get('.landscape-press');
    await name.trigger('pointerdown', { button: 2 });
    await name.trigger('contextmenu');
    await flushPromises();
    expect(document.body.querySelector('.landscape-menu-item')).toBeNull();
    wrapper.unmount();
  });
});
