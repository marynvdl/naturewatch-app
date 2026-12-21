import { computed, watch, type Ref } from 'vue';
import type * as mapboxgl from 'mapbox-gl';
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson';
import turfArea from '@turf/area';
import turfBbox from '@turf/bbox';
import useAuthStore from '@/store/AuthStore';
import useCorrectionsStore from '@/store/CorrectionsStore';
import usePlacesStore from '@/store/PlacesStore';
import { useMeasureStore } from '@/store/MeasureStore';
import { loadCorrections, type StoredCorrection } from '@/corrections/api';
import type { LngLatBounds } from '@/places/display';
import { useShapeEdit } from '@/places/boundaryEdit';

const SOURCE = 'correction-outlines';
/** The clear fill that takes clicks inside a correction. */
export const OUTLINE_FILL = 'correction-outlines-fill';
/** The outline layers, bottom to top. */
export const OUTLINE_LAYERS = [
  OUTLINE_FILL,
  'correction-outlines-casing',
  'correction-outlines-chosen',
  'correction-outlines-approved',
  'correction-outlines-submitted',
] as const;
/** The most outlines the map reads. */
const OUTLINE_LIMIT = 1000;
/** Blue, which no pressure layer uses, on a white casing for dark layers. */
const COLOUR = '#3d5afe';
/** A corrected field is small: fly no closer than this. */
const CHOSEN_MAX_ZOOM = 15;

interface OutlineProps {
  id: string;
  status: string;
  chosen: boolean;
  /** Square metres, so a click can choose the smallest of overlapping ones. */
  area: number;
}

/**
 * The correction drawn under a point, the smallest where several overlap.
 * @param map - The map.
 * @param point - A screen point.
 * @returns Its id, or null when the outlines are not drawn or none is there.
 */
export function correctionAt(
  map: mapboxgl.Map,
  point: mapboxgl.PointLike
): string | null {
  if (!map.getLayer(OUTLINE_FILL)) return null;
  const hits = map.queryRenderedFeatures(point, { layers: [OUTLINE_FILL] });
  let best: { id: string; area: number } | null = null;
  for (const hit of hits) {
    const id = hit.properties?.id;
    const area = Number(hit.properties?.area);
    if (typeof id !== 'string') continue;
    if (!best || area < best.area) best = { id, area };
  }
  return best?.id ?? null;
}

/**
 * The features the outline source holds: the submitted and approved
 * corrections, and the chosen one, even when it is rejected.
 * @param stored - The submitted and approved corrections.
 * @param chosen - The correction chosen in the list, or null.
 */
export function outlineFeatures(
  stored: StoredCorrection[],
  chosen: StoredCorrection | null
): FeatureCollection<MultiPolygon, OutlineProps> {
  const list =
    chosen && !stored.some(item => item.id === chosen.id)
      ? [...stored, chosen]
      : stored;
  return {
    type: 'FeatureCollection',
    features: list.map((item): Feature<MultiPolygon, OutlineProps> => ({
      type: 'Feature',
      geometry: item.geometry,
      properties: {
        id: item.id,
        status: item.status,
        chosen: item.id === chosen?.id,
        area: turfArea(item.geometry),
      },
    })),
  };
}

/**
 * Outline the submitted (dashed) and approved (solid) corrections while an
 * admin has the Areas list of Corrections open, draw the chosen one thicker, and fly
 * to it.
 * @param map - The Mapbox map, once MapComponent has made it.
 * @param flyToBox - Flies to a box with room for the open panels.
 */
export function useCorrectionOutlines(
  map: Ref<mapboxgl.Map | null>,
  flyToBox: (bounds: LngLatBounds, maxZoom?: number) => void
) {
  const auth = useAuthStore();
  const corrections = useCorrectionsStore();
  const placesStore = usePlacesStore();
  const measureStore = useMeasureStore();
  const shown = computed(
    () =>
      auth.isAdmin &&
      auth.editMode &&
      placesStore.adminList === 'corrections' &&
      corrections.kind === 'areas'
  );
  let stored: StoredCorrection[] = [];
  let request = 0;
  let listening: mapboxgl.Map | null = null;

  /** Whether the map's style can take sources now. */
  function ready(instance: mapboxgl.Map): boolean {
    const style = (instance as unknown as { style?: { _loaded?: boolean } })
      .style;
    return instance.isStyleLoaded() || style?._loaded === true;
  }

  /** Remove the outline layers and their source. */
  function remove(instance: mapboxgl.Map) {
    if (!ready(instance)) return;
    for (const id of OUTLINE_LAYERS) {
      if (instance.getLayer(id)) instance.removeLayer(id);
    }
    if (instance.getSource(SOURCE)) instance.removeSource(SOURCE);
  }

  /** Put the outlines on the map, or update them. */
  function draw(instance: mapboxgl.Map) {
    if (!ready(instance)) return;
    if (!shown.value) {
      remove(instance);
      return;
    }
    const data = outlineFeatures(stored, corrections.chosen);
    const source = instance.getSource(SOURCE) as
      mapboxgl.GeoJSONSource | undefined;
    if (source) {
      source.setData(data);
      return;
    }
    instance.addSource(SOURCE, { type: 'geojson', data });
    instance.addLayer({
      id: OUTLINE_FILL,
      type: 'fill',
      source: SOURCE,
      paint: { 'fill-color': COLOUR, 'fill-opacity': 0 },
    });
    instance.addLayer({
      id: 'correction-outlines-casing',
      type: 'line',
      source: SOURCE,
      paint: { 'line-color': '#ffffff', 'line-width': 4, 'line-opacity': 0.85 },
    });
    instance.addLayer({
      id: 'correction-outlines-chosen',
      type: 'line',
      source: SOURCE,
      filter: ['==', ['get', 'chosen'], true],
      paint: { 'line-color': COLOUR, 'line-width': 8, 'line-opacity': 0.35 },
    });
    instance.addLayer({
      id: 'correction-outlines-approved',
      type: 'line',
      source: SOURCE,
      filter: ['==', ['get', 'status'], 'approved'],
      paint: { 'line-color': COLOUR, 'line-width': 2 },
    });
    instance.addLayer({
      id: 'correction-outlines-submitted',
      type: 'line',
      source: SOURCE,
      filter: ['!=', ['get', 'status'], 'approved'],
      paint: {
        'line-color': COLOUR,
        'line-width': 2,
        'line-dasharray': [2, 1.5],
      },
    });
  }

  /** Read the submitted and approved corrections, then draw them. */
  async function reload() {
    const current = ++request;
    if (!shown.value) {
      stored = [];
      if (map.value) draw(map.value);
      return;
    }
    const result = await loadCorrections(
      ['submitted', 'approved'],
      OUTLINE_LIMIT
    );
    if (current !== request) return;
    stored = result.status === 'ok' ? result.corrections : [];
    if (map.value) draw(map.value);
  }

  /**
   * A click inside a correction chooses it, unless measuring or a shape edit
   * is using the click.
   * @param event - The click.
   */
  function onClick(event: mapboxgl.MapMouseEvent) {
    const instance = map.value;
    if (!instance || !shown.value || measureStore.busy) return;
    const id = correctionAt(instance, event.point);
    const item = id ? stored.find(entry => entry.id === id) : null;
    if (item && item.id !== corrections.chosen?.id) corrections.chosen = item;
  }

  watch(
    map,
    instance => {
      if (!instance || listening === instance) return;
      listening = instance;
      instance.on('style.load', () => draw(instance));
      instance.on('click', onClick);
      void reload();
    },
    { immediate: true }
  );

  watch([shown, () => corrections.version], () => void reload());

  watch(
    () => corrections.chosen,
    (chosen, before) => {
      if (map.value) draw(map.value);
      if (!chosen || chosen.id === before?.id) return;
      flyToBox(turfBbox(chosen.geometry) as LngLatBounds, CHOSEN_MAX_ZOOM);
    }
  );

  /** Closing the list, or leaving Edit mode, lets go of the chosen correction. */
  watch(shown, on => {
    if (!on) corrections.chosen = null;
  });

  // Edit shape: the chosen correction's shape in the map's draw tool.
  useShapeEdit(map, flyToBox, {
    shape: () => corrections.shapeEdit,
    write: shape => {
      corrections.shapeEdited = shape;
    },
  });

  /** Choosing another correction, or none, ends Edit shape without saving. */
  watch(
    () => corrections.chosen?.id,
    () => {
      corrections.shapeEdit = null;
    }
  );
}
