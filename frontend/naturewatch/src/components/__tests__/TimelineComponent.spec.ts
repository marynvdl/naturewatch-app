import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TimelineComponent from '@/components/TimelineComponent.vue';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import {
  laneRuns,
  laneSegments,
  laneSummary,
  markLeft,
  nearestYear,
  yearOffset,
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
    expect(yearText('Built', built[10])).toBe(
      'Built 2025 · carried forward from 2023'
    );
    expect(yearText('Built', built[8])).toBe('Built 2023');
    const loss = layerCoverage(mapLayer('Treeloss'), years);
    expect(yearText('Treeloss', loss[0], 2001)).toBe(
      'Treeloss 2015 · since 2001'
    );
  });

  it('joins years with solid lines for data and dotted ones for carried years', () => {
    const crops = layerCoverage(mapLayer('Crops'), years);
    expect(laneSegments(crops)).toEqual([
      { first: 2015, last: 2024, style: 'solid' },
      { first: 2024, last: 2025, style: 'dotted' },
    ]);
    const built = layerCoverage(mapLayer('Built'), years);
    expect(laneSegments(built)).toEqual([
      { first: 2015, last: 2025, style: 'dotted' },
    ]);
    const fire = layerCoverage(mapLayer('Fire'), years);
    expect(laneSegments(fire)).toEqual([
      { first: 2016, last: 2025, style: 'solid' },
    ]);
  });

  it('puts every year on a whole pixel and finds the nearest year', () => {
    expect(years.map(year => yearOffset(year, years))).toEqual([
      0, 28, 57, 85, 114, 142, 170, 199, 227, 256, 284,
    ]);
    expect(nearestYear(-20, years)).toBe(2015);
    expect(nearestYear(130, years)).toBe(2020);
    expect(nearestYear(400, years)).toBe(2025);
  });

  it('places the years along a narrower slider', () => {
    // A 390px phone leaves the slider 194px: 178px from the first mark to the last
    expect(years.map(year => yearOffset(year, years, 194))).toEqual([
      0, 18, 36, 53, 71, 89, 107, 125, 142, 160, 178,
    ]);
    expect(markLeft(2025, years, 194)).toBe('178.5px');
    expect(nearestYear(89, years, 194)).toBe(2020);
    expect(nearestYear(500, years, 194)).toBe(2025);
  });

  it('sums a lane up for screen readers', () => {
    const crops = layerCoverage(mapLayer('Crops'), years);
    expect(laneSummary('Crops', crops)).toBe(
      'Crops: data 2015 to 2024, 2025 carried forward from 2024.'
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
    // jsdom has no layout: the slider's column is 0–300 px.
    wrapper.get('.timeline-container').element.getBoundingClientRect = () =>
      ({
        left: 0,
        right: 300,
        top: 0,
        bottom: 44,
        width: 300,
        height: 44,
      }) as DOMRect;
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
    expect(lanes[0].findAll('.lane-line.is-dotted')).toHaveLength(1);
    expect(lanes[0].findAll('.lane-line.is-solid')).toHaveLength(0);
    expect(lanes[0].findAll('.lane-dot')).toHaveLength(11);
    expect(lanes[2].findAll('.lane-line.is-solid')).toHaveLength(1);
    expect(lanes[2].findAll('.lane-line.is-dotted')).toHaveLength(1);
  });

  it('shows no badge, and keeps the lanes open state in the store', async () => {
    const timeline = useTimelineStore();
    const wrapper = await mountWith(['Crops', 'Built', 'Treeloss']);
    expect(wrapper.find('.lanes-badge').exists()).toBe(false);
    expect(wrapper.get('.lanes-toggle').attributes('aria-label')).toBe(
      'Show the years each layer covers'
    );
    await wrapper.get('.lanes-toggle').trigger('click');
    expect(timeline.lanesOpen).toBe(true);
    expect(wrapper.find('.lanes').exists()).toBe(true);
  });

  it('closes the lanes when the store closes them, as a map click does', async () => {
    const timeline = useTimelineStore();
    const wrapper = await mountWith(['Crops']);
    await wrapper.get('.lanes-toggle').trigger('click');
    timeline.setLanesOpen(false);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.lanes').exists()).toBe(false);
  });

  it('shows the text of a dot in place of the year label', async () => {
    const wrapper = await mountWith(['Crops']);
    await wrapper.get('.lanes-toggle').trigger('click');
    const dot = wrapper.findAll('.lane-dot').at(-1)!;
    await dot.trigger('pointermove', { clientX: 8 + 284 });
    expect(wrapper.get('.year-hover').text()).toBe('2025');
    await dot.trigger('pointerenter');
    expect(wrapper.findAll('.year-hover')).toHaveLength(1);
    expect(wrapper.get('.year-hover').text()).toBe(
      'Crops 2025 · carried forward from 2024'
    );
    await dot.trigger('pointerleave');
    expect(wrapper.get('.year-hover').text()).toBe('2025');
  });

  it('follows the pointer over the slider and the lanes as one column', async () => {
    const wrapper = await mountWith(['Crops']);
    const box = wrapper.get('.timeline-box');
    await wrapper
      .get('.timeline-container')
      .trigger('pointermove', { clientX: 8 + 142 });
    expect(wrapper.get('.year-hover').text()).toBe('2020');
    expect(wrapper.find('.year-guide').exists()).toBe(false);

    await wrapper.get('.lanes-toggle').trigger('click');
    // The gap between the lanes and the slider counts too
    await wrapper.get('.lanes').trigger('pointermove', { clientX: 8 + 57 });
    expect(wrapper.get('.year-hover').text()).toBe('2017');
    expect(wrapper.find('.year-guide').exists()).toBe(true);
    // Beside the column, under the names, there is no year
    await box.trigger('pointermove', { clientX: -20 });
    expect(wrapper.find('.year-hover').exists()).toBe(false);
    await box.trigger('pointermove', { clientX: 8 + 57 });
    await box.trigger('pointerleave');
    expect(wrapper.find('.year-hover').exists()).toBe(false);
  });

  it('picks the year nearest a click above the slider', async () => {
    const wrapper = await mountWith(['Crops']);
    await wrapper.get('.lanes-toggle').trigger('click');
    await wrapper.get('.lane-track').trigger('click', { clientX: 8 + 85 });
    expect(wrapper.get('.year-readout').text()).toBe('2018');
    expect(useTimelineStore().lastActiveYear).toBe(2025);
    await wrapper.get('.lanes').trigger('click', { clientX: 8 + 114 });
    expect(wrapper.get('.year-readout').text()).toBe('2019');
  });

  it('moves the map a frame after the slider', async () => {
    const timeline = useTimelineStore();
    const wrapper = await mountWith(['Crops']);
    await wrapper.get('.lanes-toggle').trigger('click');
    await wrapper.get('.lane-track').trigger('click', { clientX: 8 });
    expect(wrapper.get('.year-readout').text()).toBe('2015');
    expect(timeline.activeYear).toBe(2025);
    await new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(timeline.activeYear).toBe(2015);
  });

  it('shows the finger cursor only over the slider column', async () => {
    const wrapper = await mountWith(['Crops']);
    const box = wrapper.get('.timeline-box');
    await box.trigger('pointermove', { clientX: 8 + 57 });
    expect(box.classes()).toContain('is-pointing');
    await box.trigger('pointermove', { clientX: -20 });
    expect(box.classes()).not.toContain('is-pointing');
  });

  it('picks a year from a click beside the slider in its row', async () => {
    const wrapper = await mountWith(['Crops']);
    await wrapper
      .get('.timeline-container')
      .trigger('click', { clientX: 8 + 28 });
    expect(wrapper.get('.year-readout').text()).toBe('2016');
  });

  it('fits the marks, the lanes and the hover line to a narrow slider', async () => {
    const width = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(194);
    const wrapper = await mountWith(['Crops']);
    width.mockRestore();
    await wrapper.get('.lanes-toggle').trigger('click');
    expect(wrapper.findAll('.tick').at(-1)!.attributes('style')).toContain(
      'left: 178.5px'
    );
    expect(wrapper.get('.lane-track').attributes('style')).toContain(
      'width: 194px'
    );
    expect(wrapper.findAll('.lane-dot').at(-1)!.attributes('style')).toContain(
      'left: 178.5px'
    );
    await wrapper.get('.lanes').trigger('pointermove', { clientX: 8 + 89 });
    expect(wrapper.get('.year-hover').text()).toBe('2020');
  });
});

describe('timeline close on a phone', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('has no close button unless it can close', () => {
    const wrapper = mount(TimelineComponent);
    expect(wrapper.find('[aria-label="Hide the timeline"]').exists()).toBe(
      false
    );
  });

  it('closes from its button and from Escape', async () => {
    const wrapper = mount(TimelineComponent, { props: { closable: true } });
    await wrapper.get('[aria-label="Hide the timeline"]').trigger('click');
    await wrapper.get('.timeline-box').trigger('keydown', { key: 'Escape' });
    expect(wrapper.emitted('close')).toHaveLength(2);
  });
});
