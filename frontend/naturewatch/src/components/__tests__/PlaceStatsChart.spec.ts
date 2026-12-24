import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import PlaceStatsChart from '@/components/PlaceStatsChart.vue';
import PlaceYearChart from '@/components/PlaceYearChart.vue';
import { buildDominant, type StatChart } from '@/places/stats';

const charts: StatChart[] = [
  {
    id: 'crops',
    label: 'Crops',
    colour: '#e59139',
    years: [2021, 2022, 2023, 2024, 2025].map(year => ({
      year,
      km2: year === 2025 ? 4 : year - 2020,
      share: null,
      carriedFrom: year === 2025 ? 2024 : null,
    })),
  },
  {
    id: 'tree_loss',
    label: 'Tree loss',
    colour: '#d487a4',
    years: [2001, 2002].map(year => ({
      year,
      km2: 1,
      share: 0.5,
      carriedFrom: null,
    })),
  },
];

describe('PlaceYearChart', () => {
  it('draws one bar a year', () => {
    const wrapper = mount(PlaceYearChart, {
      props: { chart: charts[0], markYear: 2023 },
    });
    expect(wrapper.findAll('.stats-chart-bar')).toHaveLength(5);
    expect(wrapper.find('caption').text()).toContain('Crops');
  });

  it('marks the timeline’s year', () => {
    const wrapper = mount(PlaceYearChart, {
      props: { chart: charts[0], markYear: 2023 },
    });
    const bars = wrapper.findAll('.stats-chart-bar');
    expect(bars[2].classes()).toContain('is-marked');
    expect(bars.filter(bar => bar.classes('is-marked'))).toHaveLength(1);
    expect(wrapper.find('.stats-chart-mark').text()).toBe('2023');
  });

  it('says a carried year is carried, on hover and in the table', async () => {
    const wrapper = mount(PlaceYearChart, {
      props: { chart: charts[0], markYear: 2023 },
    });
    expect(wrapper.findAll('.stats-chart-bar')[4].classes()).toContain(
      'is-carried'
    );
    const plot = wrapper.get('.stats-chart-bars');
    plot.element.getBoundingClientRect = () =>
      ({ left: 0, width: 100 }) as DOMRect;
    await plot.trigger('pointermove', { clientX: 95 });
    const tip = wrapper.get('.stats-chart-tip').text();
    expect(tip).toContain('2025');
    expect(tip).toContain('400 ha');
    expect(tip).toContain('Carried from 2024');
    expect(wrapper.find('tbody').text()).toContain('(carried from 2024)');
  });

  it('reads each year with the arrow keys', async () => {
    const wrapper = mount(PlaceYearChart, {
      props: { chart: charts[0], markYear: 2023 },
    });
    const plot = wrapper.get('.stats-chart-bars');
    await plot.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.get('.stats-chart-tip').text()).toContain('2024');
    await plot.trigger('keydown', { key: 'ArrowLeft' });
    await plot.trigger('keydown', { key: 'ArrowLeft' });
    expect(wrapper.get('.stats-chart-tip').text()).toContain('2022');
  });

  it('draws a year at 0 as a thin line', () => {
    const wrapper = mount(PlaceYearChart, {
      props: {
        chart: {
          ...charts[0],
          years: [2023, 2024].map(year => ({
            year,
            km2: year === 2023 ? 0 : 1,
            share: null,
            carriedFrom: null,
          })),
        },
        markYear: 2024,
      },
    });
    const bars = wrapper.findAll('.stats-chart-bar');
    expect(bars[0].classes()).toContain('is-zero');
    expect(bars[1].classes()).not.toContain('is-zero');
  });
});

/** Two years of dominant-pressure rows: roads carried, cropland not. */
const dominant = buildDominant(
  (
    [
      ['dominant_none_area', 2015, 90],
      ['dominant_roads_area', 2015, 4],
      ['dominant_cropland_area', 2015, 6],
      ['dominant_none_area', 2016, 100],
    ] as [string, number, number][]
  ).map(([statId, year, value]) => ({
    statId,
    year,
    value,
    sproutId: 's',
    methodId: 'area-weighted-ledger-v1',
  }))
)!;

describe('PlaceStatsChart', () => {
  const mountChart = (withDominant = true) =>
    mount(PlaceStatsChart, {
      props: {
        charts,
        dominant: withDominant ? dominant : null,
        markYear: 2015,
      },
    });
  const pressuresOnly = (wrapper: ReturnType<typeof mountChart>) =>
    wrapper
      .findAll('.stats-chart-view button')
      .find(button => button.text() === 'Pressures only')!
      .trigger('click');

  it('opens on All: the whole place, Intact first in the legend', () => {
    const wrapper = mountChart();
    const views = wrapper.findAll('.stats-chart-view button');
    expect(views.map(button => button.text())).toEqual([
      'All',
      'Pressures only',
    ]);
    expect(wrapper.get('.dominant-max').text()).toBe('100% of place');
    // Intact, Cropland and Transport in 2015; Intact in 2016.
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(4);
    // Intact, then the pressures by size: Cropland (6), Transport (4).
    expect(
      wrapper.findAll('.stats-chart-legend li').map(item => item.text())
    ).toEqual(['Intact', 'Cropland', 'Transport', 'Carried from another year']);
    expect(
      wrapper.findAll('.stats-chart-legend button').map(chip => chip.text())
    ).toEqual(['Intact', 'Cropland', 'Transport']);
  });

  it('draws one part alone from its chip, under All too', async () => {
    const wrapper = mountChart();
    const chip = (label: string) =>
      wrapper
        .findAll('.stats-chart-legend button')
        .find(button => button.text() === label)!;
    await chip('Transport').trigger('click');
    expect(chip('Transport').attributes('aria-pressed')).toBe('true');
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(1);
    expect(wrapper.get('.dominant-max').text()).toBe('4% of place');
    // A pressure stays on under Pressures only.
    await pressuresOnly(wrapper);
    expect(chip('Transport').attributes('aria-pressed')).toBe('true');
    // Intact does not.
    await wrapper
      .findAll('.stats-chart-view button')
      .find(button => button.text() === 'All')!
      .trigger('click');
    await chip('Intact').trigger('click');
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(2);
    await pressuresOnly(wrapper);
    expect(
      wrapper.findAll('.stats-chart-legend button[aria-pressed="true"]')
    ).toHaveLength(0);
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(2);
  });

  it('shows the pressures on a fitted axis, and one on its chip', async () => {
    const wrapper = mountChart();
    await pressuresOnly(wrapper);
    expect(wrapper.get('.dominant-max').text()).toBe('10% of place');
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(2);
    // 2016 has only Intact; 2017–2025 have no rows.
    expect(wrapper.findAll('.dominant-zero')).toHaveLength(10);
    const faint = () =>
      wrapper
        .findAll('.stats-chart-legend li.is-faint')
        .map(item => item.text());
    expect(faint()).toEqual(['Intact']);

    const chips = wrapper.findAll('.stats-chart-legend button');
    expect(chips.map(chip => chip.text())).toEqual(['Cropland', 'Transport']);
    await chips[0].trigger('click');
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(1);
    expect(wrapper.get('.dominant-max').text()).toBe('6% of place');
    expect(faint()).toEqual(['Intact', 'Transport']);

    // Its chip again shows the pressures together.
    await chips[0].trigger('click');
    expect(wrapper.findAll('.dominant-segment')).toHaveLength(2);
  });

  it('says a carried segment is carried, on hover', async () => {
    const wrapper = mountChart();
    expect(wrapper.findAll('.dominant-segment.is-carried')).toHaveLength(1);
    const plot = wrapper.get('.dominant-bars');
    plot.element.getBoundingClientRect = () =>
      ({ left: 0, width: 100 }) as DOMRect;
    await plot.trigger('pointermove', { clientX: 5 });
    const tip = wrapper.get('.dominant-tip').text();
    expect(tip).toContain('2015');
    expect(tip).toContain('Transport 400 ha, carried from 2026');
    expect(tip).not.toContain('%');
  });

  it('without dominant rows, has no All and always shows a pressure', () => {
    const wrapper = mountChart(false);
    expect(wrapper.find('.stats-chart-view').exists()).toBe(false);
    const buttons = wrapper.findAll('.stats-chart-legend button');
    expect(buttons.map(button => button.text())).toEqual([
      'Crops',
      'Tree loss',
    ]);
    expect(buttons[0].attributes('aria-pressed')).toBe('true');
    expect(wrapper.findAll('.stats-chart-bar')).toHaveLength(5);
  });
});
