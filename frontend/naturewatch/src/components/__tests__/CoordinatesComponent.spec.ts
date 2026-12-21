import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CoordinatesComponent from '../CoordinatesComponent.vue';
import type { CursorListState, CursorRow } from '../useCursor';

const park: CursorRow = {
  key: 'place-park',
  item: { kind: 'place', id: 'park', type: 'conservation_area' },
  name: 'Kafue National Park',
  type: 'Conservation area',
};
const mine: CursorRow = {
  key: 'feature-1',
  item: { kind: 'feature', found: {} as never, name: 'Mine', type: 'Mine' },
  name: 'Mine',
  type: 'Mine',
};

const state: CursorListState = {
  lng: 26.04,
  lat: -15.21,
  x: 100,
  y: 200,
  point: { x: 90, y: 180 },
  rows: [park, mine],
};

describe('CoordinatesComponent', () => {
  it('shows Copy coordinates, then each row with its type', () => {
    const wrapper = mount(CoordinatesComponent, { props: { state } });
    const rows = wrapper.findAll('.cursor-row');
    expect(rows.map(row => row.text())).toHaveLength(3);
    expect(rows[0].text()).toBe('15.21000° S, 26.04000° E');
    expect(rows[1].find('.cursor-name').text()).toBe('Kafue National Park');
    expect(rows[1].find('.cursor-type').text()).toBe('Conservation area');
    // A feature without a name is not named twice.
    expect(rows[2].find('.cursor-type').exists()).toBe(false);
    expect(wrapper.find('.cursor-list').attributes('style')).toContain(
      'top: 200px'
    );
  });

  it('copies the coordinates and closes', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    const wrapper = mount(CoordinatesComponent, { props: { state } });
    await wrapper.get('[aria-label="Copy coordinates"]').trigger('click');
    expect(writeText).toHaveBeenCalledWith('15.21000° S, 26.04000° E');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('reports hover and choice of a row', async () => {
    const wrapper = mount(CoordinatesComponent, { props: { state } });
    const row = wrapper.findAll('.cursor-row')[1];
    await row.trigger('mouseenter');
    await row.trigger('mouseleave');
    await row.trigger('click');
    expect(wrapper.emitted('outline')).toEqual([[park], [null]]);
    expect(wrapper.emitted('choose')).toEqual([[park]]);
  });

  it('shows nothing while closed', () => {
    const wrapper = mount(CoordinatesComponent, { props: { state: null } });
    expect(wrapper.find('.cursor-list').exists()).toBe(false);
  });
});
