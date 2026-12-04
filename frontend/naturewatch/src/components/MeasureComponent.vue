<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue';
import type MapboxDraw from '@mapbox/mapbox-gl-draw';
import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';
import turfLength from '@turf/length';
import turfArea from '@turf/area';
import turfAlong from '@turf/along';
import turfCentroid from '@turf/centroid';
import turfBearing from '@turf/bearing';
import turfDestination from '@turf/destination';
import type { Feature, Geometry, Point, Polygon } from 'geojson';
import { Eraser, Flag, Pentagon, Ruler, Trash2 } from '@lucide/vue';
import CorrectionForm from '@/components/CorrectionForm.vue';
import { isBoundaryEdit, mapDraw } from '@/places/mapDraw';
import { catalog } from '@/catalog';
import { correctableLayers, shapeProblem } from '@/corrections/form';
import useBasemapStore from '@/store/BasemapStore';
import { useMeasureStore } from '@/store/MeasureStore';
import useAuthStore from '@/store/AuthStore';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import useCorrectionsStore from '@/store/CorrectionsStore';
import type * as mapboxgl from 'mapbox-gl';

/** Using stores */
const basemapStore = useBasemapStore();
const measureStore = useMeasureStore();
const auth = useAuthStore();
const mapLayerStore = useMapLayerStore();
const timelineStore = useTimelineStore();
const corrections = useCorrectionsStore();

// Get current basemap from store
const currentBasemap = computed(() => basemapStore.currentBasemap);

const themeSatellite = computed(() => {
  return currentBasemap.value.title === 'Satellite' ? true : false;
});

/* eslint-disable vue/require-default-prop */
const props = defineProps({
  mapInstance: Object,
});

const map = ref(props.mapInstance);
const mode = ref('simple_select');
let draw: MapboxDraw | null = null;

/** Keep the length and area buttons in step with the draw tool. */
function syncMode() {
  mode.value = draw?.getMode() ?? 'simple_select';
  if (mode.value !== 'simple_select') {
    measureStore.setDrawing(true);
    return;
  }
  // The click that finishes a shape ends the mode first. Keep the flag
  // until that same click has passed, so it cannot choose a place.
  window.setTimeout(() => {
    measureStore.setDrawing(
      (draw?.getMode() ?? 'simple_select') !== 'simple_select'
    );
  }, 0);
}

/** The layers on the map that a correction can be flagged for. */
const correctable = computed(() =>
  correctableLayers(
    catalog,
    mapLayerStore.MapLayers.filter(layer => layer.visible).map(
      layer => layer.title
    )
  )
);

/** True from pressing Flag until the correction form closes. */
const correcting = ref(false);
const correctionFeatureId = ref<string | null>(null);
const correctionPolygon = ref<Polygon | null>(null);
const correctionOpen = ref(false);
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Show a short line in the panel.
 * @param text - The line.
 * @param ms - How long it stays, or 0 to keep it.
 */
function showNotice(text: string, ms = 0) {
  clearTimeout(noticeTimer);
  notice.value = text;
  if (ms > 0) noticeTimer = setTimeout(() => (notice.value = ''), ms);
}

/** Drop the correction polygon and leave correction mode. */
function endCorrection() {
  if (correctionFeatureId.value) draw?.delete(correctionFeatureId.value);
  correctionFeatureId.value = null;
  correctionPolygon.value = null;
  correctionOpen.value = false;
  if (correcting.value && draw?.getMode() === 'draw_polygon') {
    draw.changeMode('simple_select');
  }
  correcting.value = false;
  syncMode();
}

/** Start drawing a correction, or stop if one is being drawn. */
function toggleCorrection() {
  if (!draw) return;
  if (correcting.value) {
    endCorrection();
    showNotice('');
    return;
  }
  correcting.value = true;
  draw.changeMode('draw_polygon');
  showNotice('Draw the area that is wrong. Click the first point to finish.');
  syncMode();
}

/**
 * Open the form for a finished correction polygon, or ask for another one.
 * @param feature - The drawn feature.
 * @param feature.id - Its draw id.
 * @param feature.geometry - Its polygon.
 */
function startCorrection(feature: { id: string; geometry: Polygon }) {
  const problem = shapeProblem(feature.geometry);
  if (problem) {
    draw?.delete(feature.id);
    showNotice(problem);
    draw?.changeMode('draw_polygon');
    syncMode();
    return;
  }
  correctionFeatureId.value = feature.id;
  correctionPolygon.value = feature.geometry;
  showNotice('');
  correctionOpen.value = true;
}

/** Closing the form, saved or not, ends the correction. */
watch(correctionOpen, isOpen => {
  if (!isOpen && correcting.value) endCorrection();
});

/** Leaving edit mode, or turning the last pressure layer off, ends it too. */
watch(
  () => auth.editMode && correctable.value.length > 0,
  allowed => {
    if (!allowed && correcting.value) {
      endCorrection();
      showNotice('');
    }
  }
);

/**
 * The form saved a correction.
 * @param _id - The new correction.
 * @param missed - Photos that could not be added.
 */
function onCorrectionSaved(_id: string, missed: number) {
  corrections.changed();
  const text =
    missed === 0
      ? 'Correction saved for review'
      : `Correction saved for review. ${missed} ${missed === 1 ? 'photo was' : 'photos were'} not added.`;
  showNotice(text, missed === 0 ? 4000 : 8000);
}

/** Start a length or area measurement, or stop it if that tool is already on. */
function toggleMode(next: 'draw_line_string' | 'draw_polygon') {
  if (!draw) return;
  if (correcting.value) {
    endCorrection();
    showNotice('');
  }
  if (draw.getMode() === next) {
    draw.changeMode('simple_select');
  } else if (next === 'draw_line_string') {
    draw.changeMode('draw_line_string');
  } else {
    draw.changeMode('draw_polygon');
  }
  syncMode();
}

/** Remove the selected measurement. */
function deleteSelected() {
  draw?.trash();
}

/** Remove every measurement. */
function deleteAll() {
  measureStore.triggerDeleteAll();
}

/** A measurement's label: its text and where it sits. */
interface MeasureLabel {
  description: string;
  coordinates: number[];
}

/** The labels on the map, by the id of their source and layer. */
const labels = new Map<string, MeasureLabel>();

/** The id of the label source and layer for a drawn feature. */
function labelId(featureId: string | number): string {
  return `measure-label-${featureId}`;
}

/**
 * The basemap's own label font, so the label needs no new glyphs.
 * @returns A font stack.
 */
function labelFont(): string[] {
  return themeSatellite.value
    ? ['DIN Pro Medium', 'Arial Unicode MS Regular']
    : ['DIN Pro Medium', 'Arial Unicode MS Bold'];
}

/** Format a measured area in square metres, hectares, or square kilometres. */
function formatArea(areaM2: number): string {
  if (areaM2 >= 1_000_000) {
    return `${(areaM2 / 1_000_000).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    })} km²`;
  } else if (areaM2 >= 10_000) {
    return `${(areaM2 / 10_000).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    })} ha`;
  }
  return `${areaM2.toLocaleString('en-US', { maximumFractionDigits: 2 })} m²`;
}

/** Format a measured length in metres or kilometres. */
function formatDistance(distanceM: number): string {
  if (distanceM >= 1000) {
    return `${(distanceM / 1000).toLocaleString('en-US', {
      maximumFractionDigits: 2,
    })} km`;
  }
  return `${distanceM.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  })} m`;
}

/** Convert degrees to radians. */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * The label for a line or polygon, finished or still being drawn.
 * @param geometry - The drawn geometry.
 * @returns The label, or null while the shape has too few points to measure.
 */
function measureLabel(geometry: Geometry): MeasureLabel | null {
  if (geometry.type === 'LineString') {
    const line = geometry.coordinates;
    if (line.length < 2) return null;
    const distance = turfLength(
      { type: 'Feature', geometry, properties: {} },
      { units: 'meters' }
    );
    if (distance === 0) return null;
    const middle = turfAlong(geometry, distance / 2, { units: 'meters' });
    // Nudge the label off the line, along its first segment.
    const bearing = turfBearing(line[0], line[1]);
    const xOffset = Math.cos(toRadians(bearing)) * 0.02;
    const yOffset = Math.sin(toRadians(bearing)) * 0.01;
    const position = turfDestination(
      turfDestination(middle, xOffset, 90),
      yOffset,
      0
    );
    return {
      description: formatDistance(distance),
      coordinates: position.geometry.coordinates,
    };
  }
  if (geometry.type === 'Polygon') {
    const ring = geometry.coordinates[0] ?? [];
    const first = ring[0];
    const last = ring[ring.length - 1];
    // A polygon being drawn may have an open ring.
    const open = !!first && (first[0] !== last[0] || first[1] !== last[1]);
    const shape: Polygon = {
      type: 'Polygon',
      coordinates: [open ? [...ring, first] : ring],
    };
    if (shape.coordinates[0].length < 4) return null;
    const area = turfArea(shape);
    if (area === 0) return null;
    return {
      description: formatArea(area),
      coordinates: turfCentroid(shape).geometry.coordinates,
    };
  }
  return null;
}

/**
 * Put a label on the map, or move and update it.
 * @param id - The label's source and layer id.
 * @param label - Its text and position.
 */
function putLabel(id: string, label: MeasureLabel) {
  const instance = map.value as mapboxgl.Map | undefined;
  if (!instance) return;
  labels.set(id, label);
  const data: Feature<Point> = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: label.coordinates },
    properties: { description: label.description },
  };
  const source = instance.getSource(id) as mapboxgl.GeoJSONSource | undefined;
  if (source) {
    source.setData(data);
    return;
  }
  instance.addSource(id, { type: 'geojson', data });
  instance.addLayer({
    id,
    type: 'symbol',
    source: id,
    layout: {
      'text-field': ['get', 'description'],
      'text-font': labelFont(),
      'text-anchor': 'center',
      'text-allow-overlap': true,
    },
    paint: {
      'text-color': themeSatellite.value ? 'white' : 'black',
    },
  });
}

/**
 * Take a label off the map.
 * @param id - The label's source and layer id.
 */
function removeLabel(id: string) {
  const instance = map.value as mapboxgl.Map | undefined;
  labels.delete(id);
  if (!instance) return;
  if (instance.getLayer(id)) instance.removeLayer(id);
  if (instance.getSource(id)) instance.removeSource(id);
}

/**
 * Label every measurement where it is now, including one being drawn or
 * moved, and drop the labels of shapes that are gone. The boundary being
 * edited is not measured, nor is a correction polygon.
 */
function syncLabels() {
  if (!draw) return;
  const kept = new Set<string>();
  for (const feature of draw.getAll().features) {
    if (isBoundaryEdit(feature) || feature.id === undefined) continue;
    const id = labelId(feature.id);
    // A correction polygon is drawn with the same tool, and has no label.
    if (correcting.value && !labels.has(id)) continue;
    const label = measureLabel(feature.geometry);
    if (!label) continue;
    kept.add(id);
    const shown = labels.get(id);
    if (
      shown?.description === label.description &&
      shown.coordinates[0] === label.coordinates[0] &&
      shown.coordinates[1] === label.coordinates[1]
    )
      continue;
    putLabel(id, label);
  }
  [...labels.keys()].filter(id => !kept.has(id)).forEach(removeLabel);
}

let labelFrame = 0;
/** Follow the draw tool once per frame: it renders on every pointer move. */
function scheduleLabels() {
  if (labelFrame) return;
  labelFrame = requestAnimationFrame(() => {
    labelFrame = 0;
    syncLabels();
  });
}

/**
 * A finished polygon opens the correction form while a correction is drawn.
 * @param event - The draw event.
 * @param event.features - The created features.
 */
function onCreate(event: { features: { id: string; geometry: Polygon }[] }) {
  if (correcting.value && event.features[0]) {
    startCorrection(event.features[0]);
  }
}

onMounted(() => {
  if (map.value) draw = mapDraw(map.value as mapboxgl.Map);
  map.value?.on('draw.actionable', syncMode);
  map.value?.on('draw.create', syncMode);
  map.value?.on('draw.create', onCreate);
  map.value?.on('draw.delete', syncMode);
  map.value?.on('draw.modechange', syncMode);
  map.value?.on('draw.render', scheduleLabels);
  // The boundary edit changes the mode without an event when it ends.
  watch(() => measureStore.editingBoundary, syncMode);

  watch(
    () => measureStore.shouldDeleteAll,
    newValue => {
      if (newValue) {
        // Delete every measurement, but not a boundary being edited.
        draw?.delete(
          (draw?.getAll().features ?? [])
            .filter(feature => !isBoundaryEdit(feature))
            .map(feature => String(feature.id))
        );
        syncLabels();
        measureStore.resetDeleteAllTrigger();
      }
    }
  );
});

onBeforeUnmount(() => {
  map.value?.off('draw.actionable', syncMode);
  map.value?.off('draw.create', syncMode);
  map.value?.off('draw.create', onCreate);
  map.value?.off('draw.delete', syncMode);
  map.value?.off('draw.modechange', syncMode);
  map.value?.off('draw.render', scheduleLabels);
  map.value?.off('style.load', redrawLabels);
  cancelAnimationFrame(labelFrame);
  measureStore.setDrawing(false);
  clearTimeout(noticeTimer);
});

/** A new basemap drops the labels: draw them again, in its text colour. */
function redrawLabels() {
  const shown = [...labels.entries()];
  labels.clear();
  shown.forEach(([id, label]) => putLabel(id, label));
}

map.value?.on('style.load', redrawLabels);
</script>

<template>
  <div
    class="measure-panel map-panel nw"
    :class="{ 'has-flag': auth.editMode }"
  >
    <h2 class="panel-heading">Measure</h2>
    <div class="measure-tools">
      <button
        type="button"
        class="measure-tool map-control map-icon"
        :class="{ 'is-on': mode === 'draw_line_string' }"
        title="Measure length"
        aria-label="Measure length"
        :aria-pressed="mode === 'draw_line_string'"
        @click="toggleMode('draw_line_string')"
      >
        <Ruler aria-hidden="true" />
      </button>
      <button
        type="button"
        class="measure-tool map-control map-icon"
        :class="{ 'is-on': mode === 'draw_polygon' }"
        title="Measure area"
        aria-label="Measure area"
        :aria-pressed="mode === 'draw_polygon'"
        @click="toggleMode('draw_polygon')"
      >
        <Pentagon aria-hidden="true" />
      </button>
      <button
        type="button"
        class="measure-tool map-control map-icon"
        title="Delete selected measurement"
        aria-label="Delete selected measurement"
        @click="deleteSelected"
      >
        <Trash2 aria-hidden="true" />
      </button>
      <button
        type="button"
        class="measure-tool map-control map-icon"
        title="Delete all measurements"
        aria-label="Delete all measurements"
        @click="deleteAll"
      >
        <Eraser aria-hidden="true" />
      </button>
      <button
        v-if="auth.editMode"
        type="button"
        class="measure-tool map-control map-icon"
        :class="{ 'is-on': correcting }"
        :title="
          correctable.length > 0
            ? 'Flag a correction'
            : 'Turn on a pressure layer to flag a correction'
        "
        aria-label="Flag a correction"
        :aria-pressed="correcting"
        :disabled="correctable.length === 0"
        @click="toggleCorrection"
      >
        <Flag aria-hidden="true" />
      </button>
    </div>
    <p v-if="notice" class="measure-notice map-panel" role="status">
      {{ notice }}
    </p>
    <CorrectionForm
      v-if="auth.editMode"
      v-model:open="correctionOpen"
      :polygon="correctionPolygon"
      :layers="correctable"
      :timeline-year="timelineStore.activeYear"
      @saved="onCorrectionSaved"
    />
  </div>
</template>

<style scoped>
.measure-panel {
  position: relative;
  order: 0;
  pointer-events: auto;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 12px;
  width: max-content;
  margin: 0;
}

.measure-panel .panel-heading {
  white-space: nowrap;
}

/* Above the panel, so a message never widens it. */
.measure-notice {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  width: max-content;
  max-width: min(320px, calc(100vw - 24px));
  margin: 0;
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted-foreground);
}

/* On a narrow screen the Flag button would push the heading off the edge. */
@media (max-width: 720px) {
  .measure-panel.has-flag {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}

.measure-tools {
  display: flex;
  flex-direction: row;
  gap: 8px;
  padding-right: 40px;
}
</style>
