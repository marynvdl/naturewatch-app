import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import DrawerComponent from '@/components/DrawerComponent.vue';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
);

describe('DrawerComponent', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('shows Turn all off only while a layer is on, keeping its space when idle', async () => {
    const store = useMapLayerStore();
    const wrapper = mount(DrawerComponent);
    expect(wrapper.get('.hide-all').classes()).toContain('is-idle');

    store.toggleLayerVisibility('Energy');
    store.toggleLayerVisibility('Mines');
    await wrapper.vm.$nextTick();
    expect(wrapper.get('.hide-all').classes()).not.toContain('is-idle');
    expect(wrapper.get('.hide-all').attributes('aria-label')).toBe(
      'Turn all layers off'
    );
  });

  it('turns every layer and the timeline off in one click, and the same ones back on', async () => {
    const store = useMapLayerStore();
    const timeline = useTimelineStore();
    const wrapper = mount(DrawerComponent);
    await wrapper
      .findAll('.layer-button')
      .find(button => button.text() === 'Energy')!
      .trigger('click');
    await wrapper
      .findAll('.layer-button')
      .find(button => button.text() === 'Mines')!
      .trigger('click');
    expect(store.getVisibleLayers()).toHaveLength(2);

    await wrapper.get('.hide-all').trigger('click');
    expect(store.getVisibleLayers()).toEqual([]);
    expect(timeline.visible).toBe(false);
    expect(wrapper.get('.hide-all').attributes('aria-label')).toBe(
      'Turn the same layers back on'
    );

    await wrapper.get('.hide-all').trigger('click');
    expect(store.getVisibleLayers().map(layer => layer.title)).toEqual([
      'Mines',
      'Energy',
    ]);
    expect(timeline.visible).toBe(true);
    expect(wrapper.get('.hide-all').attributes('aria-label')).toBe(
      'Turn all layers off'
    );
  });

  it('offers Power lines in the Energy Kinds only, and turns the raster off', async () => {
    const store = useMapLayerStore();
    store.toggleLayerVisibility('Energy');
    store.toggleLayerVisibility('Mines');
    const wrapper = mount(DrawerComponent, { attachTo: document.body });
    await wrapper.vm.$nextTick();

    const kinds = async (title: string) => {
      await wrapper
        .get(`[aria-label="Settings for ${title}"]`)
        .trigger('click');
      await new Promise(resolve => setTimeout(resolve, 0));
      return [...document.body.querySelectorAll('.kind-toggle')];
    };

    const energy = await kinds('Energy');
    expect(energy[0].textContent?.trim()).toBe('Power lines');
    (energy[0] as HTMLButtonElement).click();
    expect(store.MapLayers.find(l => l.title === 'Energy')?.raster_off).toBe(
      true
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await new Promise(resolve => setTimeout(resolve, 0));

    const mines = await kinds('Mines');
    expect(mines.length).toBeGreaterThan(0);
    expect(mines.map(el => el.textContent?.trim())).not.toContain(
      'Power lines'
    );
    wrapper.unmount();
  });
});
