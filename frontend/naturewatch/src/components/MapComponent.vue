<script setup lang="ts">
import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  computed,
  watch,
  type Ref,
} from 'vue';
import * as mapboxgl from 'mapbox-gl';
import { useMediaQuery } from '@vueuse/core';
import { CalendarClock, Ruler } from '@lucide/vue';
import BasemapButtonComponent from '@/components/BasemapButtonComponent.vue';
import DrawerComponent from '@/components/DrawerComponent.vue';
import MeasureComponent from './MeasureComponent.vue';
import MapSetChips from '@/components/MapSetChips.vue';
import PlaceProfileComponent from '@/components/PlaceProfileComponent.vue';
import PlacesBarComponent from '@/components/PlacesBarComponent.vue';
import BlobButton from '@/components/ui/blob-button/BlobButton.vue';
import TimelineComponent from '@/components/TimelineComponent.vue';
import mark from '@/assets/logo_nw.png';
import blobPlaces from '@/assets/blob-places.png';
import blobLayers from '@/assets/blob-layers.png';
import useBasemapStore from '@/store/BasemapStore';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import type MapLayer from '@/interfaces/MapLayerInterface';
import { catalog, layerUrl as getLayerUrl } from '@/catalog';
import {
  classRasterPaint,
  sharePaintColor,
  shareRasterPaint,
  statusRasterPaint,
} from '@/catalog/rasterColor';
import { rasterSourceSpec } from '@/catalog/rasterSource';
import {
  applyFeatureFilter,
  layerBase,
  featureLayerSpecs,
  featureMapIds,
  featureOpacityPaint,
  featureSources,
} from '@/catalog/featureLayers';
import { useFeatureCard } from '@/catalog/useFeatureCard';
import FeatureCard from '@/components/FeatureCard.vue';
import DamEditForm from '@/components/DamEditForm.vue';
import useDamEditsStore from '@/store/DamEditsStore';
import { useDamEditMarker } from '@/corrections/damEditMarker';
import usePlacesStore from '@/store/PlacesStore';
import { usePlaceBoundaries } from '@/places/usePlaceBoundaries';
import { useCorrectionOutlines } from '@/corrections/outlines';
import { useBoundaryPreview } from '@/places/boundaryPreview';
import { useBoundaryEdit } from '@/places/boundaryEdit';
import { isMapboxImagery, togglesWithLabels } from '@/components/mapLabels';
import { ctrlTilt } from '@/components/mapTilt';
import { loadStartView, saveStartView } from '@/components/startView';
import useDrawerStore from '@/store/DrawerStore';
import SideButtonsComponent from '@/components/SideButtonsComponent.vue';
import CoordinatesComponent from '@/components/CoordinatesComponent.vue';
import StatusStrip from '@/components/StatusStrip.vue';
import { basemapCredit, statusSources } from '@/components/statusSources';
import type { StripState } from '@/components/useCursor';
import { useCursor } from '@/components/useCursor';
import { PHONE, SHORT } from '@/components/screenTiers';
import { track } from '@/plugins/posthog';

/** Using stores */
const basemapStore = useBasemapStore();
const mapLayerStore = useMapLayerStore();
const timelineStore = useTimelineStore();
const placesStore = usePlacesStore();
const drawerStore = useDrawerStore();
const damEdits = useDamEditsStore();
const drawerVisible = computed(() => drawerStore.visible);
const toggleDrawerVisibility = drawerStore.toggleDrawerVisibility;
const placesOpen = ref(false);
const measureOpen = ref(false);

/** On a phone the timeline opens from a button showing the year. */
const isPhone = useMediaQuery(PHONE);
const phoneTimelineOpen = ref(false);
const timelineShown = computed(
  () => timelineStore.visible && (!isPhone.value || phoneTimelineOpen.value)
);

/**
 * The phone's year button, while the timeline is closed. Measure or an open
 * place column would cover it, and the timeline is hidden beside a column.
 */
const timelinePill = computed(
  () =>
    isPhone.value &&
    timelineStore.visible &&
    !phoneTimelineOpen.value &&
    !measureOpen.value &&
    !placesOpen.value &&
    !placesStore.selectedId
);

/** It closes when it has nothing to show, so it opens fresh next time. */
watch(
  () => timelineStore.visible,
  visible => {
    if (!visible) phoneTimelineOpen.value = false;
  }
);

/** On a phone or a short window, one open panel would cover the others. */
function closeOthers(current: 'places' | 'layers' | 'measure' | 'timeline') {
  if (!window.matchMedia(`${PHONE}, ${SHORT}`).matches) return;
  if (current !== 'places') placesOpen.value = false;
  if (current !== 'layers' && drawerVisible.value) toggleDrawerVisibility();
  if (current !== 'measure') measureOpen.value = false;
  if (current !== 'timeline') phoneTimelineOpen.value = false;
}

/** Open or close Places. An open profile stays where it is. */
function togglePlaces() {
  placesOpen.value = !placesOpen.value;
  if (!placesOpen.value) return;
  closeOthers('places');
  track('panel_opened', { panel: 'places' });
}

/** Opening an admin list, from the Profile panel, opens Places to list it. */
watch(
  () => placesStore.adminList,
  open => {
    if (!open || placesOpen.value) return;
    placesOpen.value = true;
    closeOthers('places');
  }
);

/** Open or close Layers, and on a phone or a short window close the other panels. */
function toggleLayers() {
  toggleDrawerVisibility();
  if (!drawerVisible.value) return;
  closeOthers('layers');
  track('panel_opened', { panel: 'landscape' });
}

/** Open the phone's timeline, which closes the other panels. */
function openPhoneTimeline() {
  phoneTimelineOpen.value = true;
  closeOthers('timeline');
  track('panel_opened', { panel: 'timeline' });
}

/** Open or close Measure, and on a phone or a short window close the other panels. */
function toggleMeasure() {
  measureOpen.value = !measureOpen.value;
  if (!measureOpen.value) return;
  closeOthers('measure');
  track('panel_opened', { panel: 'measure' });
}

/** Props */
defineProps<{
  msg: string;
}>();

/** Data */
// Current basemap from store
const currentBasemap = computed(() => basemapStore.currentBasemap);
const visibleMapLayers = computed(() => mapLayerStore.getVisibleLayers());
const map = ref<mapboxgl.Map | null>(null);
const { zoomToSelectedPlace, flyToBox } = usePlaceBoundaries(() => map.value);
useCorrectionOutlines(map as Ref<mapboxgl.Map | null>, flyToBox);
useDamEditMarker(map as Ref<mapboxgl.Map | null>, flyToBox);
useBoundaryPreview(map as Ref<mapboxgl.Map | null>, flyToBox);
useBoundaryEdit(map as Ref<mapboxgl.Map | null>, flyToBox);
const featureCard = useFeatureCard(
  () => (map as Ref<mapboxgl.Map | null>).value
);

/** Rendered profile width. The closed Places circle parks beside it. */
const profileWidth = ref(0);
let profileObserver: ResizeObserver | null = null;

/** On a phone, the height Places takes above an open profile, in px. */
const placesBarHeight = ref(0);

/** Measure the profile column, which follows `--place-column`. */
function measureProfile() {
  const profile = document.querySelector('.map-place');
  const beside = !window.matchMedia(PHONE).matches;
  const bar = document.querySelector('.places-bar');
  placesBarHeight.value =
    !beside && placesOpen.value && bar instanceof HTMLElement
      ? Math.ceil(bar.getBoundingClientRect().height)
      : 0;
  profileWidth.value =
    beside && profile instanceof HTMLElement
      ? profile.getBoundingClientRect().width
      : 0;
}

const placesParkedWidth = computed(() =>
  !placesOpen.value && placesStore.selectedId ? profileWidth.value : 0
);

/**
 * False while the open place columns leave too little map for the timeline.
 * With no column open the timeline keeps its place, even on a phone.
 */
const timelineRoom = ref(true);

/** The narrowest slider worth showing. Beside an open column on a phone the strip is narrower. */
const MIN_SLIDER_WIDTH = 180;

/**
 * How far left the timeline moves from the middle of the map, in px, so it
 * stays clear of where the Measure panel opens. Open or closed, the same.
 */
const timelineNudge = ref(0);

/** Where the open Measure panel starts, in px from the left, or null on a phone. */
function measureLeftEdge(): number | null {
  if (window.matchMedia(PHONE).matches) return null;
  // Laid out while closed too, so the timeline keeps one place.
  const card = document.querySelector('.measure-panel');
  return card instanceof HTMLElement ? card.getBoundingClientRect().left : null;
}

/** Compare the drawn timeline with the map beside the place columns, and keep it clear of the Measure panel. */
function measureTimelineRoom() {
  const frame = document.querySelector('.map-frame');
  const timeline = document.querySelector('.timeline');
  if (!(frame instanceof HTMLElement) || !(timeline instanceof HTMLElement)) {
    return;
  }
  const box = timeline.getBoundingClientRect();
  if (!box.width) return;
  const frameBox = frame.getBoundingClientRect();
  const columns = [
    placesOpen.value ? document.querySelector('.places-bar') : null,
    placesStore.selectedId ? document.querySelector('.map-place') : null,
  ].filter(column => column !== null);
  const mapLeft = Math.max(
    frameBox.left,
    ...columns.map(column => column.getBoundingClientRect().right)
  );
  // Its place in the middle of the map, before the nudge drawn now.
  const drawn =
    parseFloat(getComputedStyle(frame).getPropertyValue('--timeline-nudge')) ||
    0;
  const left = box.left - drawn;
  const right = box.right - drawn;
  const measureLeft = measureLeftEdge();
  timelineNudge.value =
    measureLeft === null ? 0 : Math.min(0, measureLeft - 8 - right);
  const placedLeft = left + timelineNudge.value;
  const slider = timeline.querySelector('.timeline-container');
  const sliderWide =
    !(slider instanceof HTMLElement) ||
    slider.getBoundingClientRect().width >= MIN_SLIDER_WIDTH;
  timelineRoom.value =
    !columns.length ||
    (placedLeft >= mapLeft && box.right <= frameBox.right && sliderWide);
}

/** Follow the profile as it opens, closes, or the window changes. */
function observeProfile() {
  profileObserver?.disconnect();
  profileObserver = null;
  measureProfile();
  measureTimelineRoom();
  if (typeof ResizeObserver === 'undefined') return;
  profileObserver = new ResizeObserver(() => {
    measureProfile();
    measureTimelineRoom();
  });
  const watched = document.querySelectorAll(
    '.map-frame, .map-place, .places-bar, .timeline'
  );
  watched.forEach(element => profileObserver?.observe(element));
}

watch(
  () => [placesStore.selectedId, placesOpen.value, timelineShown.value],
  observeProfile,
  { flush: 'post' }
);
onMounted(observeProfile);

// Timeline visibility from store
const activeYear = computed(() => timelineStore.activeYear);

// Label visibility
const areLabelsVisible = computed(() => basemapStore.labelsVisible);
const toggleLabelsTo = basemapStore.toggleLabelsTo;
const toggleSatelliteLayerVisibility =
  basemapStore.toggleSatelliteLayerVisibility;

// What is under the cursor: the strip and the right-click list
const cursor = useCursor(
  () => map.value as unknown as mapboxgl.Map | null,
  (found, point) => featureCard.open(found, point)
);

/** The map's centre and zoom, for the strip before the pointer moves and on touch screens. */
const centreState = ref<StripState | null>(null);

/** Note where the map is centred. */
function noteCentre() {
  const current = map.value as unknown as mapboxgl.Map | null;
  if (!current) return;
  const { lng, lat } = current.getCenter();
  centreState.value = { lng, lat, zoom: current.getZoom(), name: null };
}

/** The strip's coordinates: the last pointer position, or the centre. */
const statusState = computed(() => cursor.strip.value ?? centreState.value);

/** The sources of what is on the map, credited in the strip. */
const sources = computed(() =>
  statusSources(
    catalog,
    visibleMapLayers.value.map(layer => layer.title),
    placesStore.visible ? placesStore.notice : ''
  )
);
const credit = computed(() =>
  basemapCredit(currentBasemap.value.title === 'Satellite')
);

const monochromeConfig = {
  basemap: { theme: 'monochrome', lightPreset: 'day' },
};

const mapOptions: mapboxgl.MapboxOptions = {
  accessToken:
    'pk.eyJ1IjoibmF0dXJlLXdhdGNoIiwiYSI6ImNsZWU4MHN6MjBlZmwzcG12cTdnNGJwcGEifQ.gK_j2FlTCHa0bV0cUT_3IA',
  container: 'mapDiv',
  style: currentBasemap.value.url,
  config:
    currentBasemap.value.title === 'Monochrome' ? monochromeConfig : undefined,
  // The last view kept in the browser, or Africa on a first visit.
  ...loadStartView(),
  attributionControl: false,
  projection: 'globe' as unknown as mapboxgl.Projection,
  // Tilt only with Ctrl held: see ctrlTilt.
  pitchWithRotate: false,
  touchPitch: false,
};

// Watch for changes in the visible property of map layers

const prevMapLayers = ref<MapLayer[]>(
  JSON.parse(JSON.stringify(mapLayerStore.MapLayers))
);

watch(
  () => mapLayerStore.MapLayers,
  newMapLayers => {
    newMapLayers.forEach((newLayer, index) => {
      const oldLayer = prevMapLayers.value[index];

      if (newLayer.visible !== oldLayer.visible) {
        // Fetch the latest opacity value
        const currentOpacity = mapLayerStore.getLayerOpacity(newLayer.title);
        // Updating the map
        if (map.value) {
          updateMapLayer(newLayer as any, map.value as any);
        }
        // Update opacity
        updateLayerOpacityOnMap(
          newLayer.title,
          currentOpacity,
          map.value as any
        );

        // Update the previous state only when there's a change in the visible property
        prevMapLayers.value[index] = { ...newLayer, opacity: currentOpacity };
      }
    });
  },
  { deep: true }
);

// Watch for changes in the activeYear from the timeline
watch(
  () => timelineStore.activeYear,
  (newActiveYear, oldActiveYear) => {
    mapLayerStore.MapLayers.forEach(layer => {
      // Fetch the latest opacity value
      const currentOpacity = mapLayerStore.getLayerOpacity(layer.title);
      // Updating the map
      if (map.value) {
        updateMapLayer(layer, map.value as any, oldActiveYear);
        // Update opacity
        updateLayerOpacityOnMap(layer.title, currentOpacity, map.value as any);
      }
    });
  }
);
/** Whether the Dams layer is on. Its approved edits are read the first time. */
const damsOn = computed(() =>
  mapLayerStore.MapLayers.some(
    layer =>
      layer.visible && layer.features?.some(part => part.card.record === 'dams')
  )
);
watch(
  damsOn,
  on => {
    if (on) void damEdits.ensure();
  },
  { immediate: true }
);
// Apply the feature filter from a layer's settings card, and edited dam years
watch(
  [
    () =>
      mapLayerStore.MapLayers.map(layer =>
        (layer.feature_groups_off ?? []).join(',')
      ),
    () => damEdits.years,
  ],
  () => {
    const mapInstance = map.value as mapboxgl.Map | null;
    if (!mapInstance) return;
    mapLayerStore.MapLayers.forEach(layer => {
      if (!layer.features || !layer.visible) return;
      applyFeatureFilter(
        mapInstance,
        layerBase(layer, activeYear.value),
        layer.features,
        currentBasemap.value.title === 'Satellite',
        layer.feature_groups_off ?? [],
        activeYear.value,
        damEdits.years
      );
    });
  }
);

// Show or hide a layer's own raster from its settings card, keeping its features
watch(
  () => mapLayerStore.MapLayers.map(layer => Boolean(layer.raster_off)),
  () => {
    const mapInstance = map.value as mapboxgl.Map | null;
    if (!mapInstance) return;
    mapLayerStore.MapLayers.forEach(layer => {
      if (!layer.raster_toggle || !layer.visible) return;
      const base = layerBase(layer, activeYear.value);
      [base, `${base}-solid`]
        .filter(id => mapInstance.getLayer(id))
        .forEach(id =>
          mapInstance.setLayoutProperty(
            id,
            'visibility',
            layer.raster_off ? 'none' : 'visible'
          )
        );
    });
  }
);

const mapLayersForWatching = computed(() => {
  return mapLayerStore.MapLayers.map(layer => {
    return { title: layer.title, opacity: layer.opacity };
  });
});

watch(
  mapLayersForWatching,
  (newLayers, oldLayers) => {
    newLayers.forEach((layer, index) => {
      const oldLayer = oldLayers[index];
      if (layer.opacity !== oldLayer.opacity) {
        updateLayerOpacityOnMap(layer.title, layer.opacity, map.value as any);
      }
    });
  },
  { deep: true }
);

/**
 * Updates the opacity of a Mapbox layer.
 * @param {string} layerTitle - The title of the layer to update.
 * @param {number} opacity - The new opacity value.
 * @param {mapboxgl.Map | null} map - The Mapbox map instance.
 */
function updateLayerOpacityOnMap(
  layerTitle: string,
  opacity: number,
  map: mapboxgl.Map | null
) {
  if (!map) return;
  const opacityValue = opacity / 100;
  const mapLayer = mapLayerStore.MapLayers.find(
    entry => entry.title === layerTitle
  );
  if (!mapLayer) return;
  const parts = mapLayer.features;
  for (const fullLayerId of rasterMapIds(mapLayer, activeYear.value, map)) {
    const layer = map.getLayer(fullLayerId);
    if (!layer) continue;
    const featurePaint = featureOpacityPaint(fullLayerId, opacityValue, parts);
    if (featurePaint) {
      Object.entries(featurePaint).forEach(([name, value]) =>
        map.setPaintProperty(fullLayerId, name as 'circle-opacity', value)
      );
      continue;
    }
    if (layer.type === 'raster') {
      map.setPaintProperty(fullLayerId, 'raster-opacity', opacityValue);
    }
  }
}

/** Mapbox layer ids for a catalog layer in a given year, including the solid share companion, overlays and any features. */
function rasterMapIds(
  layer: Pick<MapLayer, 'title' | 'type'>,
  year: number,
  map: mapboxgl.Map
): string[] {
  const base = layerBase(layer, year);
  const overlays = (map.getStyle()?.layers ?? [])
    .map(entry => entry.id)
    .filter(id => id.startsWith(`${base}-overlay-`));
  return [
    ...[base, `${base}-solid`].filter(id => map.getLayer(id)),
    ...overlays,
    ...featureMapIds(map, base),
  ];
}

/** Source and layer id of a layer's overlay. */
function overlayId(base: string, index: number): string {
  return `${base}-overlay-${index}`;
}

/** Remove the map layers for a catalog layer in a given year. */
function removeRasterLayers(
  layer: Pick<MapLayer, 'title' | 'type'>,
  year: number,
  map: mapboxgl.Map
) {
  rasterMapIds(layer, year, map).forEach(id => map.removeLayer(id));
}

onMounted(() => {
  // Create the controls
  // The compass resets bearing and tilt together, and shows the tilt.
  const nav = new mapboxgl.NavigationControl({ visualizePitch: true });

  // Initiate map
  const mapInstance = new mapboxgl.Map(mapOptions) as mapboxgl.Map;
  map.value = mapInstance;
  ctrlTilt(mapInstance);

  // Add the custom controls during map initialization
  mapInstance.addControl(nav, 'bottom-right');
  // A click on the map closes the lanes, and hides a phone's open timeline.
  mapInstance.on('click', () => {
    timelineStore.setLanesOpen(false);
    phoneTimelineOpen.value = false;
  });

  mapInstance.addControl(
    new mapboxgl.GeolocateControl({
      positionOptions: {
        enableHighAccuracy: true,
      },
      // When active the map will receive updates to the device's location as it changes.
      trackUserLocation: true,
      // Draw an arrow next to the location dot to indicate which direction the device is heading.
      showUserHeading: true,
    }),
    'bottom-right'
  );

  // Add event listener for style.load
  mapInstance.on('style.load', () => {
    removeMapboxImagery(mapInstance);
    // Check if basemap has a Map Layer
    if (currentBasemap.value.layer) {
      addSourceAndLayer(
        currentBasemap.value.layer,
        activeYear.value,
        mapInstance
      );
    }
    visibleMapLayers.value.forEach((layer, index) => {
      addSourceAndLayer(layer, activeYear.value, mapInstance);
    });
    setLabels(mapInstance);
  });

  mapInstance.on('moveend', () => {
    const center = mapInstance.getCenter();
    saveStartView({
      center: [center.lng, center.lat],
      zoom: mapInstance.getZoom(),
      bearing: mapInstance.getBearing(),
      pitch: mapInstance.getPitch(),
    });
  });

  featureCard.bind(mapInstance);
  cursor.bind(mapInstance);
  noteCentre();
  mapInstance.on('moveend', noteCentre);

  timelineStore.bindTileWait(() => waitForVisibleTiles(mapInstance));
});

onBeforeUnmount(() => {
  profileObserver?.disconnect();
  timelineStore.bindTileWait(() => Promise.resolve());
});

/** Methods */
/**
 * Resolve once the tiles in the current view have loaded.
 * An idle event before the new year has been drawn is ignored.
 * @param {mapboxgl.Map} mapInstance - The map showing the selected year.
 */
async function waitForVisibleTiles(mapInstance: mapboxgl.Map): Promise<void> {
  await nextTick();
  let sawLoad = false;
  const onLoading = () => {
    sawLoad = true;
  };
  mapInstance.on('dataloading', onLoading);
  await new Promise(resolve => window.setTimeout(resolve, 50));
  mapInstance.off('dataloading', onLoading);
  // A new PMTiles archive reads its header before it asks for any tile
  const sourcesLoaded = () =>
    Object.keys(mapInstance.getStyle()?.sources ?? {}).every(id =>
      mapInstance.isSourceLoaded(id)
    );
  const ready = () =>
    mapInstance.areTilesLoaded() && !mapInstance.isMoving() && sourcesLoaded();
  if (!sawLoad && ready()) return;
  await new Promise<void>(resolve => {
    let settled = false;
    let poll = 0;
    const finish = () => {
      if (settled) return;
      settled = true;
      mapInstance.off('idle', onIdle);
      window.clearTimeout(giveUp);
      window.clearTimeout(poll);
      resolve();
    };
    const onIdle = () => {
      if (ready()) finish();
    };
    const look = () => {
      if (ready()) finish();
      else poll = window.setTimeout(look, 100);
    };
    mapInstance.on('idle', onIdle);
    const giveUp = window.setTimeout(finish, 8000);
    poll = window.setTimeout(look, 100);
  });
}

/** Handle labels change on basemap */
function handleLabelsChanged(map: mapboxgl.Map | null) {
  toggleLabelsTo(!areLabelsVisible.value);
  setLabels(map);
}

/** Toggle label visibility of basemap */
function setLabels(map: mapboxgl.Map | null) {
  if (map) {
    const style = map.getStyle();
    if (style?.imports?.some(item => item.id === 'basemap')) {
      const visible = areLabelsVisible.value;
      map.setConfigProperty('basemap', 'showPlaceLabels', visible);
      map.setConfigProperty('basemap', 'showPointOfInterestLabels', visible);
      map.setConfigProperty('basemap', 'showRoadLabels', visible);
      map.setConfigProperty('basemap', 'showTransitLabels', visible);
      map.setConfigProperty('basemap', 'showAdminBoundaries', visible);
    }
    if (style && style.layers) {
      const sources = (style.sources ?? {}) as Record<string, { url?: string }>;
      style.layers
        .filter(layer => togglesWithLabels(layer, sources))
        .forEach(layer => {
          map.setLayoutProperty(
            layer.id,
            'visibility',
            areLabelsVisible.value ? 'visible' : 'none'
          );
        });
    }
  }
}

/** Remove the basemap's own satellite image, so satellite is Google only. */
function removeMapboxImagery(map: mapboxgl.Map) {
  const style = map.getStyle();
  const sources = (style?.sources ?? {}) as Record<string, { url?: string }>;
  (style?.layers ?? [])
    .filter(layer => isMapboxImagery(layer, sources))
    .forEach(layer => map.removeLayer(layer.id));
}

/** Handle basemap change */
function handleBasemapChanged(newStyleUrl: string) {
  if (map.value) {
    map.value.setStyle(
      newStyleUrl,
      currentBasemap.value.title === 'Monochrome'
        ? {
            config: monochromeConfig,
            localFontFamily: undefined,
            localIdeographFontFamily: undefined,
          }
        : undefined
    );
    const layer = currentBasemap.value.layer;
    if (layer) {
      if (map.value) {
        updateMapLayer(layer, map.value as any);
      }
      toggleSatelliteLayerVisibility();
    }
  }
}

/**
 * Updates the map layer's visibility and manages layer removal based on previous year.
 * @param layer - The MapLayer to be updated.
 * @param map - The Mapbox map instance
 * @param previousYear - Optional. The previous year of the layer to be removed.
 */
function updateMapLayer(
  layer: MapLayer,
  map: mapboxgl.Map,
  previousYear?: number
) {
  if (!layer.visible) {
    removeRasterLayers(layer, activeYear.value, map);
    return;
  }
  if (previousYear && layer.type === 'vector') {
    // The same tiles serve every year, so only what is shown of them changes.
    const base = layerBase(layer, activeYear.value);
    const drawn = featureMapIds(map, base).length > 0;
    if (getLayerUrl(layer, activeYear.value) === 'None') {
      removeRasterLayers(layer, activeYear.value, map);
    } else if (drawn && layer.features) {
      applyFeatureFilter(
        map,
        base,
        layer.features,
        currentBasemap.value.title === 'Satellite',
        layer.feature_groups_off ?? [],
        activeYear.value,
        damEdits.years
      );
    } else {
      addSourceAndLayer(layer, activeYear.value, map);
    }
    return;
  }
  addSourceAndLayer(layer, activeYear.value, map);
  if (previousYear) removeRasterLayers(layer, previousYear, map);
}

/** Add layer source to the map */
function addSourceToMap(
  layer: MapLayer,
  layerUrl: string,
  map: mapboxgl.Map | null
) {
  if (map) {
    if (
      layer.type === 'raster' &&
      !map.getSource(layerBase(layer, activeYear.value))
    ) {
      map.addSource(
        layerBase(layer, activeYear.value),
        rasterSourceSpec(layerUrl, layer.max_zoom, layer.tile_size)
      );
    } else if (
      layer.type === 'line' &&
      !map.getSource(layerBase(layer, activeYear.value))
    ) {
      map.addSource(layerBase(layer, activeYear.value), {
        type: 'vector',
        url: layerUrl,
      });
    }
    (layer.overlays ?? []).forEach((overlay, index) => {
      const id = overlayId(layerBase(layer, activeYear.value), index);
      if (!map.getSource(id)) {
        map.addSource(
          id,
          rasterSourceSpec(overlay.url, overlay.maxzoom, overlay.tileSize)
        );
      }
    });
    featureSources(layerBase(layer, activeYear.value), layer.features ?? [])
      .filter(source => !map.getSource(source.id))
      .forEach(({ id, ...source }) =>
        map.addSource(id, { type: 'vector', ...source })
      );
  }
}

/** Add layer to the map */
function addLayerToMap(layer: MapLayer, map: mapboxgl.Map | null) {
  if (map) {
    // Fetch the current opacity value
    const currentOpacity = mapLayerStore.getLayerOpacity(layer.title) / 100;

    // Add layer below labels and lines
    let firstLineId: string | undefined;
    let firstLabelId: string | undefined;

    const style = map.getStyle();
    if (style && style.layers) {
      for (const layer of style.layers) {
        if (layer.type === 'symbol') {
          firstLabelId = layer.id;
        } else if (layer.type === 'line') {
          firstLineId = layer.id;
          break;
        }
      }
    }

    const layerId = layerBase(layer, activeYear.value);
    const onStandard = !!style?.imports?.length;
    if (layer.type === 'raster') {
      const share = layer.share_paint
        ? shareRasterPaint({
            ...layer.share_paint,
            color: sharePaintColor(
              layer.share_paint,
              currentBasemap.value.title === 'Satellite'
            ),
          })
        : null;
      const variants: {
        id: string;
        paint: ReturnType<typeof classRasterPaint> | Record<string, never>;
        maxzoom?: number;
        minzoom?: number;
      }[] = share
        ? share.solid
          ? [
              { id: layerId, paint: share.graded, maxzoom: share.solidZoom },
              {
                id: `${layerId}-solid`,
                paint: share.solid,
                minzoom: share.solidZoom,
              },
            ]
          : [{ id: layerId, paint: share.graded }]
        : [
            {
              id: layerId,
              paint: layer.color_classes?.length
                ? classRasterPaint(layer.color_classes)
                : {},
            },
          ];
      variants.forEach(variant => {
        const spec: mapboxgl.RasterLayer = {
          id: variant.id,
          type: 'raster',
          source: layerId,
          layout: { visibility: layer.raster_off ? 'none' : 'visible' },
          paint: {
            'raster-opacity': currentOpacity,
            ...(layer.resampling && { 'raster-resampling': layer.resampling }),
            ...variant.paint,
          },
        };
        if (variant.maxzoom !== undefined) spec.maxzoom = variant.maxzoom;
        if (variant.minzoom !== undefined) spec.minzoom = variant.minzoom;
        if (onStandard) spec.slot = 'middle';
        map.addLayer(spec, onStandard ? undefined : firstLineId);
      });
      // Overlays draw above the layer's own raster, such as railways above roads.
      (layer.overlays ?? []).forEach((overlay, index) => {
        const id = overlayId(layerId, index);
        const spec: mapboxgl.RasterLayer = {
          id,
          type: 'raster',
          source: id,
          paint: {
            'raster-opacity': currentOpacity,
            ...(overlay.resampling && {
              'raster-resampling': overlay.resampling,
            }),
            ...statusRasterPaint(
              overlay.statusPaint,
              currentBasemap.value.title === 'Satellite'
            ),
          },
        };
        if (onStandard) spec.slot = 'middle';
        map.addLayer(spec, onStandard ? undefined : firstLineId);
      });
    } else if (layer.type === 'line') {
      // If there are additional paint properties for lines, include them here
      const spec: mapboxgl.LineLayer = {
        id: layerId,
        type: layer.type,
        source: layerId,
        'source-layer': layer.sourceLayer,
        paint: {
          // 'line-opacity': currentOpacity, // Uncomment and set if line opacity is used
        },
      };
      if (onStandard) spec.slot = 'middle';
      map.addLayer(spec, onStandard ? undefined : firstLineId);
    }
    // Features draw above the raster, below the place boundaries.
    if (layer.features) {
      featureLayerSpecs(
        layerId,
        layer.features,
        currentBasemap.value.title === 'Satellite',
        currentOpacity,
        layer.feature_groups_off ?? [],
        activeYear.value,
        damEdits.years
      ).forEach(spec => {
        if (onStandard) spec.slot = 'middle';
        map.addLayer(spec, onStandard ? undefined : firstLabelId);
      });
    }
  }
}

/** Get layer_url, add source and layer to map */
function addSourceAndLayer(
  layer: MapLayer,
  activeYear: number,
  map: mapboxgl.Map | null
) {
  if (map) {
    const layerUrl = getLayerUrl(layer, activeYear);
    if (layerUrl != 'None') {
      addSourceToMap(layer, layerUrl, map);
      addLayerToMap(layer, map);
    }
  }
}
</script>

<template>
  <div class="map-parent">
    <div
      class="map-frame"
      :style="{
        '--timeline-nudge': `${timelineNudge}px`,
        '--places-bar-height': placesBarHeight
          ? `${placesBarHeight}px`
          : undefined,
      }"
      :class="{
        'has-list': placesOpen,
        'has-place': !!placesStore.selectedId,
      }"
    >
      <div class="map-container">
        <div id="mapDiv" />
        <FeatureCard
          v-if="featureCard.card.value"
          :card="featureCard.card.value"
          @close="featureCard.close()"
          @edit="dam => (damEdits.editing = dam)"
        />
        <DamEditForm />
        <div class="map-logo">
          <img :src="mark" alt="Sooty Earth" />
        </div>
        <BlobButton
          class="blob-places"
          label="Places"
          edge="left"
          panel-id="places-panel"
          :image="blobPlaces"
          :expanded="placesOpen"
          corner
          :parked-width="placesParkedWidth"
          @toggle="togglePlaces"
        >
          <PlacesBarComponent />
        </BlobButton>
        <BlobButton
          class="blob-layers"
          label="Landscape"
          edge="right"
          panel-id="layers-panel"
          :image="blobLayers"
          :expanded="drawerVisible"
          corner
          @toggle="toggleLayers"
        >
          <DrawerComponent />
        </BlobButton>
        <MapSetChips class="map-sets" />
        <!-- Measure: a button at the foot of the right-hand column, its tools to its left. -->
        <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
        <div
          class="measure-dock"
          :class="{ 'is-open': measureOpen }"
          @keydown.esc="measureOpen = false"
        >
          <div
            id="measure-panel"
            class="measure-dock-panel"
            :inert="measureOpen ? undefined : true"
            :aria-hidden="measureOpen ? undefined : true"
          >
            <MeasureComponent v-if="map" :map-instance="map" />
          </div>
          <button
            type="button"
            class="measure-button map-control map-icon"
            :class="{ 'is-on': measureOpen }"
            title="Measure"
            aria-label="Measure"
            aria-controls="measure-panel"
            :aria-expanded="measureOpen"
            @click="toggleMeasure"
          >
            <Ruler aria-hidden="true" />
          </button>
        </div>
        <div class="map-status">
          <StatusStrip
            :state="statusState"
            :sources="sources"
            :credit="credit"
          />
        </div>
        <SideButtonsComponent />
        <!-- Places columns and the controls that sit beside them -->
        <div class="map-overlay">
          <PlaceProfileComponent
            v-if="placesStore.selectedId"
            class="map-place map-panel nw"
            :place-id="placesStore.selectedId"
            :has-next="placesStore.nextPhotoPlace !== null"
            @photos-changed="placesStore.photoCountsVersion += 1"
            @next="
              placesStore.nextPhotoPlace &&
              placesStore.openWithPhotos(placesStore.nextPhotoPlace)
            "
            @close="placesStore.clearSelection()"
            @zoom="zoomToSelectedPlace"
            @open="id => placesStore.selectPlace(id, 'list')"
            @areas="(id, name, ids) => placesStore.showRelated(id, name, ids)"
            @highlight="(id, on) => placesStore.hoverPlace(id, on)"
            @moved="
              id =>
                placesStore.selectPlace(id, placesStore.selectedFrom ?? 'map')
            "
          />
          <!-- Toggle basemap labels -->
          <div class="basemap-button">
            <button
              id="labelsButton"
              type="button"
              class="map-control"
              :class="{ 'is-on': areLabelsVisible }"
              @click="handleLabelsChanged(map as any)"
            >
              Labels
            </button>
            <!-- Toggle Basemap type -->
            <BasemapButtonComponent
              id="basmapButton"
              @basemap-changed="handleBasemapChanged"
            />
          </div>
        </div>
      </div>
      <!-- Timeline Component -->
      <TimelineComponent
        v-show="timelineShown"
        class="timeline"
        :class="{ 'is-squeezed': !timelineRoom }"
        :closable="isPhone"
        @close="phoneTimelineOpen = false"
      />
      <button
        v-if="timelinePill"
        type="button"
        class="timeline-pill map-control"
        :aria-label="`Show the timeline, at ${activeYear}`"
        @click="openPhoneTimeline"
      >
        <CalendarClock :size="16" aria-hidden="true" />
        {{ activeYear }}
      </button>
    </div>
  </div>
  <!-- The right-click list -->
  <CoordinatesComponent
    :state="cursor.list.value"
    @close="cursor.close()"
    @outline="row => cursor.hover(row)"
    @choose="row => cursor.choose(row)"
  />
</template>

<style scoped>
.logo:hover {
  will-change: filter;
  filter: drop-shadow(0 0 1em #2196f3aa);
}

.map-parent,
.map-frame {
  height: 100%;
  overflow: hidden;
}

/*
 * One layout for the places columns. The list and the profile share
 * --place-column. Everything that must clear them reads --places-offset.
 */
.map-frame {
  --place-column: clamp(300px, 27vw, 380px);
  --list-track: 0px;
  --profile-track: 0px;
  --places-offset: calc(var(--list-track) + var(--profile-track));

  position: relative;
  text-align: center;
}

.map-frame.has-list {
  --list-track: var(--place-column);
}

.map-frame.has-place {
  --profile-track: var(--place-column);
}

.map-overlay {
  position: absolute;
  inset: 0;
  z-index: 13;
  display: grid;
  grid-template-columns: var(--list-track) var(--profile-track) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  pointer-events: none;
}

.map-overlay > * {
  pointer-events: auto;
}

.map-place {
  grid-column: 2;
  grid-row: 1 / -1;
  min-width: 0;
  height: 100dvh;
  border-radius: 0;
}

.map-frame:not(.has-list) .map-place {
  grid-column: 1 / 3;
}

.map-container {
  position: relative;
  height: 100%;
}

#mapDiv {
  height: 100%;
}

/* The status strip, along the bottom right, never under an open place column or the Mapbox logo (94px + 12px). */
.map-status {
  position: absolute;
  right: 4px;
  bottom: 0;
  z-index: 4;
  display: flex;
  justify-content: flex-end;
  max-width: calc(100% - max(110px, var(--places-offset) + 8px));
}

.basemap-button {
  grid-column: 3;
  grid-row: 2;
  justify-self: start;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  /* 8px above the Mapbox logo, whose top is 29px up. */
  margin: 0 0 37px 12px;
}
/* As wide as the basemap switch under it, so the two line up. */
#labelsButton {
  justify-content: center;
  width: 56px;
  background: #f8f9f9;
  color: #24312c;
  border: 1px solid var(--border);
  box-shadow: none;
  font-size: 10px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 0;
}

#labelsButton.is-on {
  background: #3a3935;
  border-color: #3a3935;
  color: #fff;
}
.timeline {
  position: absolute;
  left: calc(var(--places-offset) + (100% - var(--places-offset)) / 2);
  /* 8px above the status strip. */
  bottom: 24px;
  top: auto;
  width: auto;
  z-index: 12;
  /* Centred on the map, moved left only as far as the Measure panel needs. */
  transform: translateX(calc(-50% + var(--timeline-nudge, 0px)));
}

/* Hidden but still laid out, so its width can be measured again. */
.timeline.is-squeezed {
  visibility: hidden;
  pointer-events: none;
}

.map-logo {
  position: absolute;
  top: 12px;
  left: 50%;
  z-index: 12;
  width: 52px;
  height: 52px;
  transform: translateX(-50%);
  pointer-events: none;
}

.map-logo img {
  width: 52px;
  height: 52px;
}

.blob-places {
  --blob-size: 96px;
  --blob-label: 17px;
  top: 12px;
  left: 12px;
  z-index: 14;
  --panel-inset-top: 0px;
  --panel-inset-left: 0px;
}

.blob-layers {
  /* Just below the Account button, whether or not it shows. */
  --blob-size: 96px;
  --blob-label: 17px;
  top: 52px;
  right: 12px;
  z-index: 14;
  --panel-inset-top: 52px;
  --panel-inset-right: 12px;
  /*
   * The open panel ends 8px above the right-hand column: Measure at 24px, then
   * locate and the zoom pill, 8px apart, five buttons tall in all.
   */
  --layers-panel-max: max(
    200px,
    calc(100dvh - 52px - 48px - 5 * var(--map-control-height))
  );
}

/* A place's name, above the pointer that rests on it. */
/* Under the Landscape circle, or under the Landscape panel while it is open. */
.map-sets {
  position: absolute;
  /* Right of the 52px mark at the top centre, on its middle; clear of open place columns. */
  top: 22px;
  left: max(calc(50% + 34px), calc(var(--places-offset) + 12px));
  /* Wraps before it reaches the Landscape circle. */
  max-width: calc(50% - 150px);
  z-index: 13;
}

/* The foot of the right-hand column, 8px above the status strip. */
.measure-dock {
  position: absolute;
  right: 12px;
  bottom: 24px;
  z-index: 15;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Laid out while closed, so the timeline can keep clear of it. */
.measure-dock-panel {
  visibility: hidden;
  opacity: 0;
  transition:
    opacity 160ms ease,
    visibility 160ms;
}

.measure-dock.is-open .measure-dock-panel {
  visibility: visible;
  opacity: 1;
}

.map-parent {
  padding: 0;
}

/* The compact tier (src/components/screenTiers.ts): smaller circles. */
@media (min-width: 721px) and (max-height: 820px),
  (min-width: 721px) and (max-width: 1366px) {
  .blob-places,
  .blob-layers {
    --blob-size: 80px;
    --blob-label: 14px;
  }
}

/* The phone tier (src/components/screenTiers.ts). */
/* The list and the profile share one column, stacked, beside a strip of map. */
@media (max-width: 720px) {
  .map-frame {
    --place-column: min(360px, calc(100vw - 72px));
    --places-offset: max(var(--list-track), var(--profile-track));
  }

  .map-frame.has-list.has-place {
    --places-list-height: 50dvh;
  }

  .map-overlay {
    grid-template-columns: var(--places-offset) minmax(0, 1fr);
  }

  .map-place,
  .map-frame:not(.has-list) .map-place {
    grid-column: 1;
    grid-row: 1 / -1;
  }

  /* Under Places, which shrinks to its search while a place is open. */
  .has-list .map-place {
    align-self: end;
    height: calc(100dvh - var(--places-bar-height, 50dvh));
  }

  /*
   * The open timeline spans the map beside any open column, above the Mapbox
   * logo and the attribution line, over the corner controls until it closes.
   */
  .timeline {
    right: 8px;
    bottom: 30px;
    left: calc(var(--places-offset) + 8px);
    z-index: 16;
    transform: none;
  }

  /* The closed timeline: the year in a button, between the corner controls. */
  .timeline-pill {
    position: absolute;
    bottom: 30px;
    left: calc(var(--places-offset) + (100% - var(--places-offset)) / 2);
    z-index: 12;
    height: 44px;
    padding: 0 16px;
    font-variant-numeric: tabular-nums;
    transform: translateX(-50%);
  }

  .basemap-button {
    grid-column: 2;
  }

  /* The strip beside an open column holds the right-hand column, then these above it. */
  .has-list .basemap-button,
  .has-place .basemap-button {
    margin-bottom: calc(48px + 5 * var(--map-control-height));
  }

  /* The circles take less of a phone: 64px, the size beside an open column. */
  .blob-places,
  .blob-layers {
    --blob-size: 64px;
    --blob-label: 11px;
  }

  /* Under the mark at the top centre of the map. */
  .map-sets {
    top: 72px;
    left: calc(var(--places-offset) + (100% - var(--places-offset)) / 2);
    max-width: calc(100% - var(--places-offset) - 24px);
    transform: translateX(-50%);
  }

  /* The strip beside an open column fits only the chips' buttons, under Landscape. */
  .has-list .map-sets,
  .has-place .map-sets {
    top: 124px;
    right: 4px;
    left: auto;
    z-index: 15;
    max-width: none;
    transform: none;
  }

  .has-list .map-sets :deep(.map-set-chips),
  .has-place .map-sets :deep(.map-set-chips) {
    flex-direction: column;
    align-items: flex-end;
  }

  .has-list .map-sets :deep(.map-set-label),
  .has-place .map-sets :deep(.map-set-label) {
    display: none;
  }

  .has-list .map-sets :deep(.map-set-chip),
  .has-place .map-sets :deep(.map-set-chip) {
    padding: 0 3px;
  }

  .has-list .blob-layers,
  .has-place .blob-layers,
  .has-list .measure-dock,
  .has-place .measure-dock {
    right: 4px;
  }

  .has-list :deep(.mapboxgl-ctrl-bottom-right),
  .has-place :deep(.mapboxgl-ctrl-bottom-right) {
    right: 4px;
  }
}
</style>
