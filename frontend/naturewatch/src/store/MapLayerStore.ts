import { defineStore } from 'pinia';
import { ref } from 'vue';
import type MapLayer from '@/interfaces/MapLayerInterface';
import { buildMapLayers, catalog } from '@/catalog';
import { track } from '@/plugins/posthog';

const useMapLayerStore = defineStore('mapLayer', () => {
  // State
  /** Layers come from src/catalog/layers.json */
  const MapLayers = ref<MapLayer[]>(buildMapLayers(catalog));
  /** The layers the last Turn all off hid, until one is turned on by hand. */
  const lastHidden = ref<string[]>([]);

  // Getters
  /** Get layers */
  function getVisibleLayers(): MapLayer[] {
    return MapLayers.value.filter(layer => layer.visible);
  }

  /**
   * Get layer opacity
   * @param title - The title of the layer
   * @returns The opacity value of the layer
   */
  function getLayerOpacity(title: string): number {
    const layer = MapLayers.value.find(layer => layer.title === title);
    return layer ? layer.opacity : 100; // Default to 100 if layer is not found
  }

  // Actions
  /**
   * Toggle layer visibility
   * @param title
   */
  function toggleLayerVisibility(title: string): void {
    const layerToUpdate = MapLayers.value.find(layer => layer.title === title);
    if (layerToUpdate) {
      layerToUpdate.visible = !layerToUpdate.visible;
      if (layerToUpdate.visible) lastHidden.value = [];
      track('layer_toggled', { layer: title, on: layerToUpdate.visible });
    }
  }

  /**
   * Update layer opacity
   * @param title - The title of the layer
   * @param opacity - The new opacity value
   */
  function updateLayerOpacity(title: string, opacity: number): void {
    const layerToUpdate = MapLayers.value.find(layer => layer.title === title);
    if (layerToUpdate) {
      layerToUpdate.opacity = opacity;
    }
  }

  /**
   * Turn a set of feature groups on or off, such as the groups behind one colour.
   * @param title - The title of the layer
   * @param ids - Feature group ids
   * @param on - Whether to show them
   */
  function setFeatureGroups(title: string, ids: string[], on: boolean): void {
    const layer = MapLayers.value.find(entry => entry.title === title);
    if (!layer) return;
    const off = (layer.feature_groups_off ?? []).filter(
      id => !ids.includes(id)
    );
    layer.feature_groups_off = on ? off : [...off, ...ids];
  }

  /**
   * Show or hide a layer's raster, keeping its features.
   * @param title - The title of the layer
   * @param on - Whether to show it
   */
  function setRasterShown(title: string, on: boolean): void {
    const layer = MapLayers.value.find(entry => entry.title === title);
    if (layer) layer.raster_off = !on;
  }

  /** Turn every layer off, and remember which were on. Opacity and Kinds stay as they are. */
  function hideAllLayers(): void {
    lastHidden.value = MapLayers.value
      .filter(layer => layer.visible)
      .map(layer => layer.title);
    MapLayers.value.forEach(layer => {
      layer.visible = false;
    });
  }

  /**
   * Turn these layers back on, and forget the remembered set.
   * @param titles - The layers to turn on.
   */
  function restoreLayers(titles: string[]): void {
    MapLayers.value.forEach(layer => {
      if (titles.includes(layer.title)) layer.visible = true;
    });
    lastHidden.value = [];
  }

  return {
    MapLayers,
    lastHidden,
    hideAllLayers,
    restoreLayers,
    setFeatureGroups,
    setRasterShown,
    getVisibleLayers,
    getLayerOpacity,
    toggleLayerVisibility,
    updateLayerOpacity,
  };
});

export default useMapLayerStore;
