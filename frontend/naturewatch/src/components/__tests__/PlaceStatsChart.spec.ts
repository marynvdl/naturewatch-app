import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import PlaceStatsChart from '@/components/PlaceStatsChart.vue';
import type { StatChart } from '@/places/stats';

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

describe('PlaceStatsChart', () => {
  it('shows the first type, and another on its button', async () => {
    const wrapper = mount(PlaceStatsChart, {
      props: { charts, markYear: 2023 },
    });
    const buttons = wrapper.findAll('.stats-chart-type');
    expect(buttons.map(button => button.text())).toEqual([
      'Crops',
      'Tree loss',
    ]);
    expect(buttons[0].attributes('aria-pressed')).toBe('true');
    expect(wrapper.findAll('.stats-chart-bar')).toHaveLength(5);

    await buttons[1].trigger('click');
    expect(wrapper.findAll('.stats-chart-bar')).toHaveLength(2);
    expect(wrapper.find('caption').text()).toContain('Tree loss');
  });

  it('marks the timeline’s year', () => {
    const wrapper = mount(PlaceStatsChart, {
      props: { charts, markYear: 2023 },
    });
    const bars = wrapper.findAll('.stats-chart-bar');
    expect(bars[2].classes()).toContain('is-marked');
    expect(bars.filter(bar => bar.classes('is-marked'))).toHaveLength(1);
    expect(wrapper.find('.stats-chart-mark').text()).toBe('2023');
  });

  it('says a carried year is carried, on hover and in the table', async () => {
    const wrapper = mount(PlaceStatsChart, {
      props: { charts, markYear: 2023 },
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
    expect(tip).toContain('4.00 km²');
    expect(tip).toContain('Carried from 2024');
    expect(wrapper.find('tbody').text()).toContain('(carried from 2024)');
  });

  it('reads each year with the arrow keys', async () => {
    const wrapper = mount(PlaceStatsChart, {
      props: { charts, markYear: 2023 },
    });
    const plot = wrapper.get('.stats-chart-bars');
    await plot.trigger('keydown', { key: 'ArrowRight' });
    expect(wrapper.get('.stats-chart-tip').text()).toContain('2024');
    await plot.trigger('keydown', { key: 'ArrowLeft' });
    await plot.trigger('keydown', { key: 'ArrowLeft' });
    expect(wrapper.get('.stats-chart-tip').text()).toContain('2022');
  });
});
