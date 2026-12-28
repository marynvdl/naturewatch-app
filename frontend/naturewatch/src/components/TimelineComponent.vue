<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import {
  ChartNoAxesGantt,
  Hourglass,
  Pause,
  Play,
  Timer,
  X,
} from '@lucide/vue';
import useTimelineStore from '@/store/TimelineStore';
import useMapLayerStore from '@/store/MapLayerStore';
import TimelineLanes from '@/components/TimelineLanes.vue';
import {
  MARK_INSET,
  SLIDER_WIDTH,
  layersWithoutYear,
  markLeft,
  nearestYear,
  yearOffset,
} from '@/components/laneText';
import { timelineRange } from '@/catalog';
import { Slider } from '@/components/ui/slider';

const props = defineProps<{
  /** On a phone the timeline opens from a button, and closes again. */
  closable?: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

/** Escape closes a timeline that can close. */
function closeOnEscape(event: KeyboardEvent) {
  if (props.closable && event.key === 'Escape') emit('close');
}

const timelineStore = useTimelineStore();
const mapLayerStore = useMapLayerStore();
const row = ref<HTMLElement | null>(null);
/** The lanes above the slider. Closed until asked for. */
const lanesOpen = ref(false);
/** The slider's box, for placing the hover line. */
const container = ref<HTMLElement | null>(null);
/** The slider's width in px: 300 on a wide screen, what is left of the row on a narrow one. */
const sliderWidth = ref(SLIDER_WIDTH);
let sliderObserver: ResizeObserver | null = null;

/** Read the slider's width. The lanes, the marks and the hover line follow it. */
function measureSlider() {
  const width = container.value?.clientWidth ?? 0;
  if (width > 0) sliderWidth.value = width;
}

/** The year under the pointer, anywhere in the slider's column. */
const hoverYear = ref<number | null>(null);
/** The hover text of the dot under the pointer. It takes the place of the year label. */
const dotText = ref<string | null>(null);

/** The year nearest the pointer, while it is over the slider's column. */
function yearUnder(event: MouseEvent): number | null {
  const slider = container.value;
  if (!slider) return null;
  const box = slider.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right) return null;
  return nearestYear(
    event.clientX - box.left - MARK_INSET,
    years.value,
    sliderWidth.value
  );
}

/** Follow the pointer over the lanes and the slider as one column, gaps included. */
function onBoxMove(event: PointerEvent) {
  hoverYear.value = yearUnder(event);
  if (hoverYear.value === null) dotText.value = null;
}

/** Clear the hover year and text when the pointer leaves the timeline. */
function clearHover() {
  hoverYear.value = null;
  dotText.value = null;
}

/** A click anywhere in the slider's column picks the nearest year. The slider and the buttons handle their own clicks. */
function onBoxClick(event: MouseEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest('.timeline-slider, button')) return;
  const year = yearUnder(event);
  if (year !== null) pickYear(year);
}

/** Where the hover line and year sit in the timeline box: the middle of the year mark's pixel. */
const hoverLeft = computed(() => {
  if (hoverYear.value === null || !container.value) return null;
  const mark = yearOffset(hoverYear.value, years.value, sliderWidth.value);
  return `${container.value.offsetLeft + MARK_INSET + mark + 0.5}px`;
});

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
    void sendYear(year);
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
  selectedYear.value = previous;
  jumpYearIcon.value = jumpYearIcon.value === 'rest' ? 'moved' : 'rest';
}

/** Keep the slider thumb on the selected year. */
function onSlider(value: number[] | undefined) {
  const year = value?.[0];
  if (typeof year !== 'number') return;
  selectedYear.value = year;
}

/** A year waiting to reach the map, and a promise that settles once it has. */
let queuedYear: number | null = null;
let yearSent: Promise<void> = Promise.resolve();

/**
 * Send a year to the map once the slider has painted it.
 * The map swaps its layers in the same task, which would otherwise hold the thumb back.
 * Years sent in the meantime collapse into the last one.
 */
function sendYear(year: number): Promise<void> {
  const waiting = queuedYear !== null;
  queuedYear = year;
  if (!waiting) {
    yearSent = new Promise(resolve => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const next = queuedYear;
          queuedYear = null;
          if (next !== null) timelineStore.previewActiveYear(next);
          resolve();
        })
      );
    });
  }
  return yearSent;
}

watch(selectedYear, year => {
  void sendYear(year);
});

/** Choose a year from a click along a lane. */
function pickYear(year: number) {
  stopPlay();
  if (year === selectedYear.value) return;
  pendingPrevious = null;
  timelineStore.setPreviousYear(selectedYear.value);
  selectedYear.value = year;
}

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
  return yearSent
    .then(() =>
      Promise.all([
        timelineStore.waitForTiles(),
        new Promise(resolve => window.setTimeout(resolve, 800)),
      ])
    )
    .then(() => undefined);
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
  measureSlider();
  if (typeof ResizeObserver !== 'undefined' && container.value) {
    sliderObserver = new ResizeObserver(measureSlider);
    sliderObserver.observe(container.value);
  }
  const el = row.value;
  if (!el) return;
  el.addEventListener('pointerdown', onPointerDown, true);
  el.addEventListener('keydown', onKeyDown, true);
  el.addEventListener('keyup', onKeyUp);
});

onBeforeUnmount(() => {
  stopPlay();
  sliderObserver?.disconnect();
  const el = row.value;
  if (!el) return;
  el.removeEventListener('pointerdown', onPointerDown, true);
  el.removeEventListener('keydown', onKeyDown, true);
  el.removeEventListener('keyup', onKeyUp);
});
</script>

<template>
  <!-- The lanes and the slider are one column for hover and clicks. The slider stays the keyboard control. -->
  <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
  <div
    class="timeline-box"
    :class="{ 'is-pointing': hoverYear !== null }"
    @pointermove="onBoxMove"
    @pointerleave="clearHover"
    @click="onBoxClick"
    @keydown="closeOnEscape"
  >
    <template v-if="hoverLeft">
      <span
        v-if="lanesOpen"
        class="year-guide"
        :style="{ left: hoverLeft }"
        aria-hidden="true"
      />
      <span class="year-hover" :style="{ left: hoverLeft }" aria-hidden="true">
        {{ dotText ?? hoverYear }}
      </span>
    </template>
    <TimelineLanes
      v-if="lanesOpen"
      :layers="layersOn"
      :year="selectedYear"
      :years="years"
      :width="sliderWidth"
      @dot="text => (dotText = text)"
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
      <div ref="container" class="timeline-container">
        <div class="timeline-ticks" aria-hidden="true">
          <span
            v-for="year in years"
            :key="year"
            class="tick"
            :style="{ left: markLeft(year, years, sliderWidth) }"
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
      <button
        v-if="closable"
        type="button"
        class="timeline-icon"
        aria-label="Hide the timeline"
        title="Hide the timeline"
        @click="emit('close')"
      >
        <X :size="16" />
      </button>
    </div>
  </div>
</template>

<style scoped>
/* A click does something anywhere in the slider's column. */
.timeline-box.is-pointing {
  cursor: pointer;
}

/* The box grows upward when the lanes open: the map anchors it at the bottom. */
.timeline-box {
  position: relative;
  cursor: default;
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
  width: 42px;
  flex: none;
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
  position: relative;
  flex: none;
  color: #3a3935;
  cursor: pointer;
}

/* Under the dots and the slider: 3px, centred on the middle of the year mark's pixel. */
.year-guide {
  position: absolute;
  top: 0;
  bottom: 22px;
  z-index: 0;
  width: 3px;
  background: rgba(58, 57, 53, 0.3);
  pointer-events: none;
  transform: translateX(-50%);
}

.year-hover {
  position: absolute;
  white-space: nowrap;
  bottom: calc(100% + 4px);
  z-index: 6;
  padding: 2px 7px;
  border-radius: 6px;
  background: #1f1f1d;
  color: #fff;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  transform: translateX(-50%);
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
  background: #6b6a66;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 15px;
  text-align: center;
}

/* On a narrow screen the timeline spans the map, and the slider takes the width left over. */
@media (max-width: 720px) {
  .timeline-container {
    flex: 1 1 0;
    width: auto;
    min-width: 0;
  }
}

.timeline-icon:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}

/* The full row height, so the column takes clicks above and below the slider too. */
.timeline-container {
  position: relative;
  z-index: 1;
  display: flex;
  width: 300px;
  height: 44px;
  align-items: center;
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
