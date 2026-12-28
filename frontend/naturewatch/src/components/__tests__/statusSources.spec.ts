import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { catalog } from '@/catalog';
import StatusStrip from '@/components/StatusStrip.vue';
import { basemapCredit, statusSources } from '@/components/statusSources';

describe('status strip sources', () => {
  it('lists the sources of the layers that are on, in catalog order, then the places notice', () => {
    const sources = statusSources(
      catalog,
      ['Dams', 'Crops'],
      'Conservation areas: WDPCA'
    );
    expect(sources.map(source => source.name)).toEqual([
      'UMD GLAD annual cropland',
      'Global Dam Watch and Overture Maps base',
      'Conservation areas: WDPCA',
    ]);
    expect(sources[0].url).toBe(
      'https://glad.umd.edu/dataset/annual-croplands'
    );
  });

  it('lists nothing with no layer on and no places shown', () => {
    expect(statusSources(catalog, [], '')).toEqual([]);
  });

  it('credits Mapbox and OpenStreetMap, and Google on satellite', () => {
    expect(basemapCredit(false).map(source => source.name)).toEqual([
      '© Mapbox',
      '© OpenStreetMap',
    ]);
    expect(basemapCredit(true).map(source => source.name)).toEqual([
      '© Mapbox',
      '© OpenStreetMap',
      'Imagery © Google',
    ]);
  });

  it('shows the sources, the credit, the coordinates and zoom, and Info', () => {
    const wrapper = mount(StatusStrip, {
      props: {
        state: { lng: 20, lat: 2, zoom: 2.5, name: null },
        sources: statusSources(catalog, ['Crops'], ''),
        credit: basemapCredit(false),
      },
    });
    expect(wrapper.get('.status-sources a').attributes('href')).toBe(
      'https://glad.umd.edu/dataset/annual-croplands'
    );
    expect(wrapper.get('.status-credit').text()).toContain('© OpenStreetMap');
    expect(wrapper.get('.status-cursor').text()).toContain('z2.5');
    expect(wrapper.find('[aria-label="More info"]').exists()).toBe(true);
  });
});
