import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import useMapLayerStore from '../MapLayerStore';

describe('map layer store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('turns feature groups off and on again', () => {
    const store = useMapLayerStore();
    const energy = () => store.MapLayers.find(l => l.title === 'Energy');
    expect(energy()?.feature_groups_off).toBeUndefined();
    store.setFeatureGroups('Energy', ['coal'], false);
    store.setFeatureGroups('Energy', ['other', 'storage'], false);
    expect(energy()?.feature_groups_off).toEqual(['coal', 'other', 'storage']);
    store.setFeatureGroups('Energy', ['other', 'storage'], true);
    expect(energy()?.feature_groups_off).toEqual(['coal']);
    store.setFeatureGroups('Energy', ['coal'], false);
    expect(energy()?.feature_groups_off).toEqual(['coal']);
  });

  it('turns a raster off and on again', () => {
    const store = useMapLayerStore();
    const energy = () => store.MapLayers.find(l => l.title === 'Energy');
    expect(energy()?.raster_toggle).toBe('Power lines');
    expect(energy()?.raster_off).toBeFalsy();
    store.setRasterShown('Energy', false);
    expect(energy()?.raster_off).toBe(true);
    store.setRasterShown('Energy', true);
    expect(energy()?.raster_off).toBe(false);
  });

  it('turns every layer off and keeps their settings', () => {
    const store = useMapLayerStore();
    store.toggleLayerVisibility('Energy');
    store.toggleLayerVisibility('Mines');
    store.updateLayerOpacity('Energy', 40);
    store.setFeatureGroups('Energy', ['coal'], false);
    store.setRasterShown('Energy', false);
    store.hideAllLayers();
    expect(store.getVisibleLayers()).toEqual([]);
    const energy = store.MapLayers.find(l => l.title === 'Energy');
    expect(energy?.opacity).toBe(40);
    expect(energy?.feature_groups_off).toEqual(['coal']);
    expect(energy?.raster_off).toBe(true);
  });
});
