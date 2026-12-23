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
    wrapper.element.getBoundingClientRect = () =>
      ({ left: 0, width: 60 }) as DOMRect;
    await wrapper.trigger('pointermove', { clientX: 59 });
    expect(wrapper.get('.sparkline-tip').text()).toBe('2017 300 ha');
    await wrapper.trigger('pointerleave');
    expect(wrapper.find('.sparkline-tip').exists()).toBe(false);
  });
});
