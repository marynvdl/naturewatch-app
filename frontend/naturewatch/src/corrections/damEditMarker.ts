import { computed, watch, type Ref } from 'vue';
import * as mapboxgl from 'mapbox-gl';
import useAuthStore from '@/store/AuthStore';
import useDamEditsStore from '@/store/DamEditsStore';
import type { LngLatBounds } from '@/places/display';

/** The blue of the correction outlines. */
const COLOUR = '#3d5afe';
/** A dam and its reservoir fit the map here. */
const CHOSEN_MAX_ZOOM = 13;

/**
 * Mark the dam edit chosen in the Corrections list, and fly to it.
 * @param map - The Mapbox map, once MapComponent has made it.
 * @param flyToBox - Flies to a box with room for the open panels.
 */
export function useDamEditMarker(
  map: Ref<mapboxgl.Map | null>,
  flyToBox: (bounds: LngLatBounds, maxZoom?: number) => void
) {
  const auth = useAuthStore();
  const damEdits = useDamEditsStore();
  const chosen = computed(() =>
    auth.isAdmin && auth.editMode ? damEdits.chosen : null
  );
  let marker: mapboxgl.Marker | null = null;

  watch(chosen, (edit, before) => {
    if (edit?.id === before?.id) return;
    marker?.remove();
    marker = null;
    if (!edit || !map.value) return;
    marker = new mapboxgl.Marker({ color: COLOUR, scale: 0.8 })
      .setLngLat([edit.lon, edit.lat])
      .addTo(map.value);
    flyToBox([edit.lon, edit.lat, edit.lon, edit.lat], CHOSEN_MAX_ZOOM);
  });
}
