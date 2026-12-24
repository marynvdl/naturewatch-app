import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import PlaceSparkline from '@/components/PlaceSparkline.vue';

const years = [2015, 2016, 2017].map((year, index) => ({
  year,
  km2: index + 1,
  share: null,
  carriedFrom: null,
}));

describe('PlaceSparkline', () => {
  it('marks its first and last year, and names a year on hover', async () => {
    const wrapper = mount(PlaceSparkline, {
      props: { years, colour: '#e59139' },
    });
    expect(wrapper.findAll('.sparkline-end')).toHaveLength(2);
    expect(wrapper.attributes('aria-label')).toBe('2015 to 2017');
    const svg = wrapper.get('svg');
    svg.element.getBoundingClientRect = () =>
      ({ left: 0, width: 60 }) as DOMRect;
    await svg.trigger('pointermove', { clientX: 59 });
    expect(wrapper.get('.sparkline-tip').text()).toBe('2017 300 ha');
    await svg.trigger('pointerleave');
    expect(wrapper.find('.sparkline-tip').exists()).toBe(false);
  });

  it('starts a later line further along the shared axis, after a lead-in', () => {
    const wrapper = mount(PlaceSparkline, {
      props: {
        years,
        colour: '#e59139',
        axis: { first: 2001, last: 2017 },
        width: 100,
      },
    });
    const [first] = wrapper.findAll('.sparkline-end');
    // 2015 is 14 of 16 years along the 92px between the 4px ends.
    expect(Number(first.attributes('cx'))).toBeCloseTo(4 + (14 / 16) * 92);
    expect(wrapper.find('.sparkline-lead').exists()).toBe(true);
  });

  it('has no lead-in when it starts with the axis', () => {
    const wrapper = mount(PlaceSparkline, {
      props: { years, colour: '#e59139', axis: { first: 2015, last: 2017 } },
    });
    expect(wrapper.find('.sparkline-lead').exists()).toBe(false);
  });
});
