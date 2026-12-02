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
});
