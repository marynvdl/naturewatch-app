<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { ChartNoAxesGantt, Hourglass, Pause, Play, Timer } from '@lucide/vue';
import useTimelineStore from '@/store/TimelineStore';
import useMapLayerStore from '@/store/MapLayerStore';
import TimelineLanes from '@/components/TimelineLanes.vue';
import { layersWithoutYear } from '@/components/laneText';
import { timelineRange } from '@/catalog';
import { Slider } from '@/components/ui/slider';

const timelineStore = useTimelineStore();
const mapLayerStore = useMapLayerStore();
const row = ref<HTMLElement | null>(null);
/** The lanes above the slider. Closed until asked for. */
const lanesOpen = ref(false);

const selectedYear = ref(timelineStore.activeYear);
const jumpYearIcon = ref<'rest' | 'moved'>('rest');
const playing = ref(false);
const years = computed(() => {
  const marks: number[] = [];
  for (let year = timelineRange.min; year <= timelineRange.max; year += 1) {
    marks.push(year);
  }
  return marks;
});
let playGeneration = 0;

const layersOn = computed(() => mapLayerStore.getVisibleLayers());

/** Layers that are on and show another year, or nothing, in the selected year. */
const badge = computed(() =>
  layersWithoutYear(layersOn.value, selectedYear.value)
);

const lanesLabel = computed(() => {
  const action = lanesOpen.value
    ? 'Hide the years each layer covers'
    : 'Show the years each layer covers';
  if (badge.value === 0) return action;
  const layers =
    badge.value === 1 ? '1 layer shows' : `${badge.value} layers show`;
  return `${action}. ${layers} another year, or none, in ${selectedYear.value}.`;
});

const yearKeys = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/**
 * Year selected when the current change started.
 * The slider reports every tick, so this is kept until the change settles.
 */
let pendingPrevious: number | null = null;

/** Keep the year from before a slider drag or click. Capture runs first. */
function beginGesture(event: PointerEvent) {
  const target = event.target;
  if (!(target instanceof Element) || !target.closest('.timeline-slider'))
    return;
  stopPlay();
  if (pendingPrevious === null) pendingPrevious = selectedYear.value;
}

/** Keep the year from before a keyboard step. Capture runs before the thumb moves. */
function beginKey(event: KeyboardEvent) {
  if (!yearKeys.has(event.key)) return;
  if (pendingPrevious === null) pendingPrevious = selectedYear.value;
}

/** Commit a keyboard step once the thumb has moved. */
function endKey(event: KeyboardEvent) {
  if (!yearKeys.has(event.key)) return;
  endGesture();
}

/**
 * Store the year from before this change, after the slider has settled.
 * The year watcher is deferred, so the read waits for that flush.
 */
function endGesture() {
  const origin = pendingPrevious;
  void nextTick(() => {
    if (pendingPrevious !== origin) return;
    pendingPrevious = null;
    const year = selectedYear.value;
    timelineStore.previewActiveYear(year);
    if (origin !== null && origin !== year) {
      timelineStore.setPreviousYear(origin);
    }
  });
}

/** Swap the selected year with the year that was selected before it. */
function jumpToPreviousYear() {
  const previous = timelineStore.lastActiveYear;
  const current = selectedYear.value;
  if (previous === current) return;
  pendingPrevious = null;
  timelineStore.setPreviousYear(current);
  timelineStore.previewActiveYear(previous);
  selectedYear.value = previous;
  jumpYearIcon.value = jumpYearIcon.value === 'rest' ? 'moved' : 'rest';
}

/** Keep the slider thumb on the selected year. */
function onSlider(value: number[] | undefined) {
  const year = value?.[0];
  if (typeof year !== 'number') return;
  selectedYear.value = year;
}

watch(selectedYear, year => {
  timelineStore.previewActiveYear(year);
});

/** Stop the automatic year steps. */
function stopPlay() {
  playing.value = false;
  playGeneration += 1;
}

/** Advance one year. */
function stepPlay() {
  const origin = selectedYear.value;
  pendingPrevious = null;
  timelineStore.setPreviousYear(origin);
  selectedYear.value = origin + 1;
}

/** Hold at least this long, and until the tiles in view have loaded. */
function pauseForTiles(): Promise<void> {
  return Promise.all([
    timelineStore.waitForTiles(),
    new Promise(resolve => window.setTimeout(resolve, 800)),
  ]).then(() => undefined);
}

/** Step through the years once each year's tiles are on the map. */
async function runPlay() {
  const generation = ++playGeneration;
  playing.value = true;
  while (playing.value && generation === playGeneration) {
    await pauseForTiles();
    if (!playing.value || generation !== playGeneration) return;
    if (selectedYear.value >= timelineRange.max) {
      stopPlay();
      return;
    }
    stepPlay();
  }
}

/** Play or pause the walk through the years. */
function togglePlay() {
  if (playing.value) {
    stopPlay();
    return;
  }
  if (selectedYear.value >= timelineRange.max) {
    pendingPrevious = null;
    timelineStore.setPreviousYear(selectedYear.value);
    selectedYear.value = timelineRange.min;
  }
  void runPlay();
}

watch(
  () => timelineStore.visible,
  visible => {
    if (!visible) stopPlay();
  }
);

/** Note the year before a pointer drag. */
function onPointerDown(event: Event) {
  beginGesture(event as PointerEvent);
}

/** Note the year before a keyboard step. */
function onKeyDown(event: Event) {
  beginKey(event as KeyboardEvent);
}

/** Commit a keyboard step. */
function onKeyUp(event: Event) {
  endKey(event as KeyboardEvent);
}

onMounted(() => {
  const el = row.value;
  if (!el) return;
  el.addEventListener('pointerdown', onPointerDown, true);
  el.addEventListener('keydown', onKeyDown, true);
  el.addEventListener('keyup', onKeyUp);
});

onBeforeUnmount(() => {
  stopPlay();
  const el = row.value;
  if (!el) return;
  el.removeEventListener('pointerdown', onPointerDown, true);
  el.removeEventListener('keydown', onKeyDown, true);
  el.removeEventListener('keyup', onKeyUp);
});
</script>

<template>
  <div class="timeline-box">
    <TimelineLanes
      v-if="lanesOpen"
      :layers="layersOn"
      :year="selectedYear"
      :years="years"
    />
    <div ref="row" class="timelineRow">
      <span class="year-readout">{{ selectedYear }}</span>
      <button
        type="button"
        class="timeline-icon"
        :aria-label="playing ? 'Pause the years' : 'Play the years'"
        :aria-pressed="playing"
        @click="togglePlay"
      >
        <Pause v-if="playing" :size="16" />
        <Play v-else :size="16" />
      </button>
      <div class="timeline-container">
        <div class="timeline-ticks" aria-hidden="true">
          <span
            v-for="year in years"
            :key="year"
            class="tick"
            :style="{
              left: `${((year - timelineRange.min) / (timelineRange.max - timelineRange.min)) * 100}%`,
            }"
          />
        </div>
        <Slider
          class="timeline-slider"
          :model-value="[selectedYear]"
          :min="timelineRange.min"
          :max="timelineRange.max"
          :step="1"
          aria-label="Year"
          @update:model-value="onSlider"
          @value-commit="endGesture"
        />
      </div>
      <button
        type="button"
        class="timeline-icon"
        aria-label="Jump between this year and the previous year"
        @click="jumpToPreviousYear"
      >
        <Hourglass v-if="jumpYearIcon === 'rest'" :size="16" />
        <Timer v-else :size="16" />
      </button>
      <button
        type="button"
        class="timeline-icon lanes-toggle"
        :class="{ 'is-open': lanesOpen }"
        :aria-label="lanesLabel"
        :aria-pressed="lanesOpen"
        @click="lanesOpen = !lanesOpen"
      >
        <ChartNoAxesGantt :size="16" />
        <span v-if="badge > 0" class="lanes-badge" aria-hidden="true">
          {{ badge }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* The box grows upward when the lanes open: the map anchors it at the bottom. */
.timeline-box {
  padding: 0 8px 0 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #f8f9f9;
}

.timelineRow {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  flex-wrap: nowrap;
}

.year-readout {
  min-width: 2.6rem;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  color: #3a3935;
}

.timeline-icon {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #3a3935;
  cursor: pointer;
}

.timeline-icon {
  position: relative;
}

.lanes-toggle.is-open {
  background: #e6e6e2;
}

.lanes-badge {
  position: absolute;
  top: -3px;
  right: -4px;
  min-width: 15px;
  height: 15px;
  box-sizing: border-box;
  padding: 0 3px;
  border-radius: 8px;
  background: #c2410c;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 15px;
  text-align: center;
}

.timeline-icon:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}

.timeline-container {
  position: relative;
  width: 300px;
}

.timeline-ticks {
  position: absolute;
  left: 8px;
  right: 8px;
  top: 50%;
  z-index: 1;
  height: 0;
  pointer-events: none;
}

/* The dots sit on the track, and the thumb sits on the dots. */
.timeline-slider :deep([data-slot='slider-thumb']) {
  z-index: 2;
}

.tick {
  position: absolute;
  width: 6px;
  height: 6px;
  border: 1.5px solid #3a3935;
  border-radius: 50%;
  background: #fff;
  transform: translate(-50%, -50%);
}
</style>
