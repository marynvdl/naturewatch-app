<script setup lang="ts">
import { computed, ref } from 'vue';
import PlaceSparkline from '@/components/PlaceSparkline.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import {
  columnAt,
  columnCentre,
  formatAxisPercent,
  niceCeiling,
} from '@/places/chartGeometry';
import {
  OLD_GROWTH_COLOUR,
  formatShare,
  formatStatHa,
  type DominantChart,
  type DominantSegment,
  type DominantYear,
} from '@/places/stats';

const props = defineProps<{
  dominant: DominantChart;
  /** The timeline's year, marked on the chart. */
  markYear: number;
}>();

/** The plot's height, in px: segments are sized in px so the gaps stay true. */
const HEIGHT = 96;
/** A segment this tall or taller has a gap of the surface above it. */
const GAP_FROM = 3;

/** Whole place: a 100% bar. Pressures only: the pressures on a fitted axis. */
const scale = ref<'whole' | 'pressures'>('whole');
/** Clicking the chosen scale again keeps it: one scale is always chosen. */
const scaleModel = computed({
  get: () => scale.value,
  set: (value: unknown) => {
    if (value === 'whole' || value === 'pressures') scale.value = value;
  },
});

/** The top of the axis, in percent of the place. */
const axisTop = computed(() =>
  scale.value === 'whole'
    ? 100
    : niceCeiling(
        Math.max(...props.dominant.years.map(item => item.pressureShare), 0)
      )
);

const bars = computed(() =>
  props.dominant.years.map(item => {
    const shown = item.segments.filter(
      segment => scale.value === 'whole' || segment.pressure
    );
    const blocks = shown.map((segment, index) => {
      const px =
        axisTop.value > 0 ? (segment.share / axisTop.value) * HEIGHT : 0;
      return {
        segment,
        px,
        gap: index < shown.length - 1 && px >= GAP_FROM,
      };
    });
    return {
      item,
      blocks,
      empty: !shown.length,
      marked: item.year === props.markYear,
    };
  })
);

const active = ref<number | null>(null);
const activeBar = computed(() =>
  active.value === null ? null : (bars.value[active.value] ?? null)
);
const markedBar = computed(() => bars.value.find(bar => bar.marked) ?? null);

/** The segments of a year in the hover, top first as in the bar. */
function tipSegments(item: DominantYear): DominantSegment[] {
  return item.segments
    .filter(segment => scale.value === 'whole' || segment.pressure)
    .slice()
    .reverse();
}

/** One segment in words: name, hectares and share. */
function describe(segment: DominantSegment): string {
  return `${segment.label} ${formatStatHa(segment.km2)} ha · ${formatShare(segment.share)}%`;
}

/** A year in words, for screen readers and the table. */
function describeYear(item: DominantYear): string {
  const segments = tipSegments(item);
  if (!segments.length) return 'No pressure';
  return segments
    .map(segment => {
      return `${describe(segment)}${carriedText(segment.carriedFrom)}`;
    })
    .join(', ');
}

const valueText = computed(() => {
  const bar = activeBar.value ?? markedBar.value;
  return bar ? `${bar.item.year}: ${describeYear(bar.item)}` : undefined;
});

/**
 *
 */
function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  active.value = columnAt(
    event.clientX - box.left,
    box.width,
    bars.value.length
  );
}

/**
 *
 */
function onKey(event: KeyboardEvent) {
  const count = bars.value.length;
  const step =
    event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (!step || !count) return;
  event.preventDefault();
  const from =
    active.value ??
    Math.max(
      bars.value.findIndex(bar => bar.marked),
      step > 0 ? -1 : count
    );
  active.value = Math.min(count - 1, Math.max(0, from + step));
}

/** The plot, to place the hover. */
const plot = ref<HTMLElement | null>(null);
/** Room the hover needs below the plot before it opens above it instead. */
const TIP_ROOM = 280;

/**
 * The hover is fixed to the window, so the tab's scrolling box does not clip
 * it. It opens below the plot, or above it near the window's foot.
 */
const tipStyle = computed(() => {
  if (active.value === null || !plot.value) return {};
  const box = plot.value.getBoundingClientRect();
  const at = columnCentre(active.value, bars.value.length);
  const left = box.left + (box.width * at) / 100;
  const shift = at < 25 ? '-10%' : at > 75 ? '-90%' : '-50%';
  const below =
    window.innerHeight - box.bottom >= TIP_ROOM || box.top < TIP_ROOM;
  return {
    left: `${left}px`,
    transform: `translateX(${shift})`,
    ...(below
      ? { top: `${box.bottom + 24}px` }
      : { bottom: `${window.innerHeight - box.top + 6}px` }),
  };
});

/** A segment's classes listed under it: only when it has more than one. */
function tipClasses(segment: DominantSegment) {
  return segment.classes.length > 1 ? segment.classes : [];
}

/** A segment's line in the hover, carried where it has no class lines. */
function tipLine(segment: DominantSegment): string {
  return tipClasses(segment).length
    ? describe(segment)
    : `${describe(segment)}${carriedText(segment.carriedFrom)}`;
}

/** A class's line in the hover. */
function classLine(cls: DominantSegment['classes'][number]): string {
  return `${cls.label} ${formatStatHa(cls.km2)} ha${carriedText(cls.carriedFrom)}`;
}

/** ", carried from <year>" or nothing. */
function carriedText(carriedFrom: number | null): string {
  return carriedFrom === null ? '' : `, carried from ${carriedFrom}`;
}

const markLabel = computed(() => {
  const index = bars.value.findIndex(bar => bar.marked);
  const at = index < 0 ? -1 : columnCentre(index, bars.value.length);
  return at >= 15 && at <= 85
    ? { year: bars.value[index].item.year, left: `${at}%` }
    : null;
});

/** The legend: what the bars of the chosen scale can hold. */
const legend = computed(() =>
  props.dominant.legend.filter(item => scale.value === 'whole' || item.pressure)
);

/** Old-growth in the timeline's year, or the nearest year with data. */
const oldGrowthYear = computed(() => {
  const years = props.dominant.oldGrowth;
  return (
    years.find(item => item.year === props.markYear) ??
    (props.markYear < years[0]?.year ? years[0] : years[years.length - 1])
  );
});
</script>

<template>
  <div class="dominant">
    <div class="dominant-head">
      <SegmentedControl
        v-model="scaleModel"
        type="single"
        variant="outline"
        size="sm"
        aria-label="Scale"
        class="dominant-scale"
      >
        <SegmentedControlItem value="whole">Whole place</SegmentedControlItem>
        <SegmentedControlItem value="pressures">
          Pressures only
        </SegmentedControlItem>
      </SegmentedControl>
      <span v-if="oldGrowthYear" class="dominant-old-growth">
        Old-growth
        <PlaceSparkline
          :years="dominant.oldGrowth"
          :mark-year="oldGrowthYear.year"
          :colour="OLD_GROWTH_COLOUR"
          :note="`Old-growth, ${dominant.oldGrowth[0]?.year}–${dominant.oldGrowth[dominant.oldGrowth.length - 1]?.year}`"
        />
        <strong v-if="oldGrowthYear.share !== null">
          {{ formatShare(oldGrowthYear.share) }}%
        </strong>
      </span>
    </div>

    <div class="dominant-plot">
      <span class="dominant-max">
        {{ formatAxisPercent(axisTop) }} of place
      </span>
      <div
        ref="plot"
        class="dominant-bars"
        role="slider"
        tabindex="0"
        aria-label="Dominant pressure by year"
        :aria-valuemin="bars[0]?.item.year"
        :aria-valuemax="bars[bars.length - 1]?.item.year"
        :aria-valuenow="(activeBar ?? markedBar)?.item.year"
        :aria-valuetext="valueText"
        :style="{ height: `${HEIGHT}px` }"
        @keydown="onKey"
        @blur="active = null"
        @pointermove="onPointer"
        @pointerleave="active = null"
      >
        <div
          v-for="(bar, index) in bars"
          :key="bar.item.year"
          class="dominant-slot"
          :class="{ 'is-active': active === index, 'is-marked': bar.marked }"
        >
          <span v-if="bar.empty" class="dominant-zero" />
          <span v-else class="dominant-bar">
            <span
              v-for="block in bar.blocks"
              :key="block.segment.id"
              class="dominant-segment"
              :class="{
                'has-gap': block.gap,
                'is-carried': block.segment.carriedFrom !== null,
              }"
              :style="{
                height: `${block.px}px`,
                background: block.segment.colour,
              }"
            />
          </span>
        </div>
        <div
          v-if="activeBar"
          class="dominant-tip"
          role="status"
          :style="tipStyle"
        >
          <strong>{{ activeBar.item.year }}</strong>
          <span v-if="activeBar.empty">No pressure mapped</span>
          <template
            v-for="segment in tipSegments(activeBar.item)"
            :key="segment.id"
          >
            <span class="dominant-tip-row">
              <span
                class="dominant-key"
                :style="{ background: segment.colour }"
              />
              {{ tipLine(segment) }}
            </span>
            <span
              v-for="cls in tipClasses(segment)"
              :key="cls.id"
              class="dominant-tip-class"
            >
              {{ classLine(cls) }}
            </span>
          </template>
        </div>
      </div>
      <div class="dominant-years" aria-hidden="true">
        <span>{{ bars[0]?.item.year }}</span>
        <span
          v-if="markLabel"
          class="dominant-mark"
          :style="{ left: markLabel.left }"
        >
          {{ markLabel.year }}
        </span>
        <span>{{ bars[bars.length - 1]?.item.year }}</span>
      </div>
    </div>

    <ul class="dominant-legend" aria-label="Legend">
      <li v-for="item in legend" :key="item.id">
        <span class="dominant-key" :style="{ background: item.colour }" />
        {{ item.label }}
      </li>
      <li>
        <span class="dominant-key is-carried-key" />
        Carried from another year
      </li>
    </ul>

    <table class="sr-only">
      <caption>Dominant pressure by year</caption>
      <thead>
        <tr>
          <th scope="col">Year</th>
          <th scope="col">Area and share</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="bar in bars" :key="bar.item.year">
          <th scope="row">{{ bar.item.year }}</th>
          <td>{{ describeYear(bar.item) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.dominant {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dominant-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.dominant-old-growth {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.dominant-old-growth strong {
  font-weight: 500;
  color: var(--foreground);
}

.dominant-plot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.dominant-bars {
  position: relative;
  display: flex;
  align-items: flex-end;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.dominant-bars:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}

.dominant-slot {
  position: relative;
  display: flex;
  flex: 1 1 0;
  justify-content: center;
  align-items: flex-end;
  height: 100%;
  padding: 0 1px;
}

/* The timeline's year and the bar under the pointer: a tick under the bar. */
.dominant-slot.is-marked::after,
.dominant-slot.is-active::after {
  content: '';
  position: absolute;
  bottom: -4px;
  left: 50%;
  width: min(calc(100% - 2px), 24px);
  height: 2px;
  background: var(--foreground);
  transform: translateX(-50%);
}

.dominant-slot.is-active:not(.is-marked)::after {
  background: var(--muted-foreground);
}

.dominant-bar {
  display: flex;
  flex-direction: column-reverse;
  width: 100%;
  max-width: 24px;
  overflow: hidden;
  border-radius: 4px 4px 0 0;
}

.dominant-segment {
  display: block;
  flex: none;
  box-sizing: border-box;
}

.dominant-segment.has-gap {
  border-top: 1px solid var(--background);
}

.dominant-segment.is-carried {
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 4px,
    color-mix(in srgb, var(--background) 55%, transparent) 4px 5px
  ) !important;
}

/* A year with no pressure: a thin line at 0, so the plot is not blank. */
.dominant-zero {
  width: 100%;
  max-width: 24px;
  height: 2px;
  background: var(--muted-foreground);
}

.dominant-years {
  position: relative;
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
}

.dominant-mark {
  position: absolute;
  top: 0;
  color: var(--foreground);
  font-weight: 500;
  transform: translateX(-50%);
}

.dominant-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: var(--muted-foreground);
}

.dominant-legend li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.dominant-key {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.is-carried-key {
  background: repeating-linear-gradient(
    45deg,
    var(--muted-foreground) 0 2px,
    var(--background) 2px 4px
  );
}

.dominant-tip {
  position: fixed;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: max-content;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font-size: 12px;
  pointer-events: none;
}

.dominant-tip-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dominant-tip-class {
  padding-left: 14px;
  color: var(--muted-foreground);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
