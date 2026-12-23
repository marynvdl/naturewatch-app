import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TimelineComponent from '@/components/TimelineComponent.vue';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import {
  laneRuns,
  laneSummary,
  runText,
  yearText,
} from '@/components/laneText';
import { buildMapLayers, catalog, layerCoverage } from '@/catalog';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

const years = [
  2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025,
];
const mapLayer = (title: string) =>
  buildMapLayers(catalog).find(layer => layer.title === title)!;

describe('timeline lane text', () => {
  it('words a lane carried forward and back', () => {
    const built = layerCoverage(mapLayer('Built'), years);
    expect(laneRuns(built)).toEqual([
      { kind: 'carried', from: 2023, first: 2015, last: 2022 },
      { kind: 'data', from: undefined, first: 2023, last: 2023 },
      { kind: 'carried', from: 2023, first: 2024, last: 2025 },
    ]);
    expect(yearText('Built', built[3])).toBe(
      'Built 2018 · carried back from 2023'
    );
    expect(yearText('Built', built[10])).toBe('Built 2025 · carried from 2023');
    expect(runText('Built', laneRuns(built)[1])).toBe('Built · data 2023');
  });

  it('sums a lane up for screen readers', () => {
    const crops = layerCoverage(mapLayer('Crops'), years);
    expect(laneSummary('Crops', crops)).toBe(
      'Crops: data 2015 to 2024, 2025 carried from 2024.'
    );
    const fire = layerCoverage(mapLayer('Fire'), years);
    expect(laneSummary('Fire', fire)).toBe(
      'Fire: 2015 not drawn, data 2016 to 2025.'
    );
    const loss = layerCoverage(mapLayer('Treeloss'), years);
    expect(laneSummary('Treeloss', loss, 2001)).toBe(
      'Treeloss: data 2015 to 2025, with data since 2001.'
    );
  });
});

describe('TimelineComponent lanes', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const mountWith = async (titles: string[]) => {
    const store = useMapLayerStore();
    titles.forEach(title => store.toggleLayerVisibility(title));
    const wrapper = mount(TimelineComponent);
    await wrapper.vm.$nextTick();
    return wrapper;
  };

  it('keeps the lanes closed until the button is pressed', async () => {
    const wrapper = await mountWith(['Crops', 'Built', 'Treeloss']);
    const button = wrapper.get('.lanes-toggle');
    expect(button.attributes('aria-pressed')).toBe('false');
    expect(wrapper.find('.lanes').exists()).toBe(false);

    await button.trigger('click');
    expect(button.attributes('aria-pressed')).toBe('true');
    const lanes = wrapper.findAll('.lane');
    expect(lanes.map(lane => lane.get('.lane-title').text())).toEqual([
      'Built',
      'Treeloss',
      'Crops',
    ]);
    expect(lanes[1].findAll('.lane-since')).toHaveLength(1);
    expect(lanes[0].findAll('.lane-run.is-carried')).toHaveLength(2);
  });

  it('counts the layers without their own year on the badge', async () => {
    const timeline = useTimelineStore();
    expect(timeline.activeYear).toBe(2025);
    const wrapper = await mountWith(['Crops', 'Built', 'Treeloss']);
    expect(wrapper.get('.lanes-badge').text()).toBe('2');
    expect(wrapper.get('.lanes-toggle').attributes('aria-label')).toContain(
      '2 layers show another year, or none, in 2025.'
    );
  });

  it('counts Built carried back in 2016', async () => {
    useTimelineStore().previewActiveYear(2016);
    const wrapper = await mountWith(['Crops', 'Built', 'Treeloss']);
    expect(wrapper.get('.lanes-badge').text()).toBe('1');
  });

  it('hides the badge when every layer has the year', async () => {
    const wrapper = await mountWith(['Treeloss', 'Fire']);
    expect(wrapper.find('.lanes-badge').exists()).toBe(false);
  });

  it('shows the hover text of a dot', async () => {
    const wrapper = await mountWith(['Crops']);
    await wrapper.get('.lanes-toggle').trigger('click');
    const dots = wrapper.findAll('.lane-dot');
    await dots[dots.length - 1].trigger('pointerenter');
    expect(wrapper.get('.lane-tip').text()).toBe(
      'Crops 2025 · carried from 2024'
    );
    await wrapper.get('.lane-track').trigger('pointerleave');
    expect(wrapper.find('.lane-tip').exists()).toBe(false);
  });
});
