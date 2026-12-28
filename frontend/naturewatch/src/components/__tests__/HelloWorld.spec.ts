import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import MapComponent from '../MapComponent.vue';

vi.mock('mapbox-gl', () => {
  class Map {
    on() {
      return this;
    }
    once() {
      return this;
    }
    off() {
      return this;
    }
    addControl() {
      return this;
    }
    areTilesLoaded() {
      return true;
    }
    isMoving() {
      return false;
    }
    loaded() {
      return true;
    }
    isStyleLoaded() {
      return false;
    }
    getBounds() {
      return null;
    }
    getCanvas() {
      return document.createElement('canvas');
    }
    getPadding() {
      return { top: 0, right: 0, bottom: 0, left: 0 };
    }
    getCenter() {
      return { lng: 20, lat: 2 };
    }
    getZoom() {
      return 2.5;
    }
  }
  class NavigationControl {}
  class GeolocateControl {}
  return { Map, NavigationControl, GeolocateControl };
});

describe('Map', () => {
  it('mounts the round controls, the Measure button and the status strip', () => {
    class ResizeObserver {
      observe() {
        return undefined;
      }
      unobserve() {
        return undefined;
      }
      disconnect() {
        return undefined;
      }
    }
    window.ResizeObserver = ResizeObserver;
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList;

    const wrapper = mount(MapComponent, {
      global: { plugins: [createPinia()] },
      props: { msg: 'Hello Vitest' },
    });

    expect(wrapper.text()).toContain('Places');
    expect(wrapper.text()).toContain('Landscape');
    expect(wrapper.find('[aria-label="Measure"]').exists()).toBe(true);
    expect(wrapper.get('.status-strip').text()).toContain('© Mapbox');
  });
});
