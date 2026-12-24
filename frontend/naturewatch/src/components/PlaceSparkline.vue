<script setup lang="ts">
import { computed, ref } from 'vue';
import { sparklinePoints } from '@/places/chartGeometry';
import { copyFigure } from '@/places/copyFigure';
import { copyHa, formatStatHa, type StatYear } from '@/places/stats';

const props = withDefaults(
  defineProps<{
    years: StatYear[];
    /** The part's colour, for the end dots and the lead-in. */
    colour: string;
    /** What the line shows, on hover, when it is not the row's own figure. */
    note?: string | null;
    /**
     * The years every line of the tab shares. A line that starts later than
     * the axis starts further right, after a dotted lead-in.
     */
    axis?: { first: number; last: number } | null;
    /** The row's name, for what a copy says. */
    label?: string;
    width?: number;
  }>(),
  { note: null, axis: null, label: '', width: 96 }
);

const HEIGHT = 20;
/** Room for the dots at the edges. */
const PAD = 4;

const span = computed(() => {
  const list = props.years;
  return (
    props.axis ?? {
      first: list[0]?.year ?? 0,
      last: list[list.length - 1]?.year ?? 0,
    }
  );
});

/** x of a year on the shared axis. */
function xOf(year: number): number {
  const { first, last } = span.value;
  const inner = props.width - 2 * PAD;
  return last > first ? PAD + ((year - first) / (last - first)) * inner : PAD;
}

const points = computed(() => {
  const at = sparklinePoints(
    props.years.map(item => item.km2),
    { width: props.width, height: HEIGHT, pad: PAD }
  );
  return props.years.map((item, index) => ({
    item,
    x: xOf(item.year),
    y: at[index].y,
  }));
});
/** With nothing in any year, the line lies on the baseline in the part's colour. */
const empty = computed(() => props.years.every(item => item.km2 <= 0));
const ends = computed(() => {
  const list = points.value;
  return list.length ? [list[0], list[list.length - 1]] : [];
});
/** The dotted lead-in from the axis's start to a line that starts later. */
const leadIn = computed(() => {
  const first = ends.value[0];
  return first && first.x > PAD + 1 ? first : null;
});

/** The year under the pointer, or null. */
const active = ref<number | null>(null);
const activePoint = computed(() =>
  active.value === null ? null : (points.value[active.value] ?? null)
);
const svg = ref<SVGSVGElement | null>(null);

/** The pointer picks the nearest year of the line. */
function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  if (!box.width || !points.value.length) return;
  const x = ((event.clientX - box.left) / box.width) * props.width;
  let best = 0;
  points.value.forEach((point, index) => {
    if (Math.abs(point.x - x) < Math.abs(points.value[best].x - x))
      best = index;
  });
  active.value = best;
}

/** A right-click copies the year under the pointer. */
function onCopy(event: MouseEvent) {
  const point = activePoint.value;
  if (!point) return;
  copyFigure(
    event,
    copyHa(point.item.km2),
    `${props.label}, ${point.item.year}, ha`
  );
}

/** The hover is fixed to the window, so the tab's scrolling box does not clip it. */
const tipStyle = computed(() => {
  if (!activePoint.value || !svg.value) return {};
  const box = svg.value.getBoundingClientRect();
  return {
    left: `${box.left + (activePoint.value.x / props.width) * box.width}px`,
    top: `${box.top - 6}px`,
  };
});

const ariaLabel = computed(() => {
  const [first, last] = ends.value;
  if (!first || !last) return undefined;
  const range = `${first.item.year} to ${last.item.year}`;
  return props.note ? `${range}, ${props.note.toLowerCase()}` : range;
});
</script>

<template>
  <span class="sparkline" role="img" :aria-label="ariaLabel">
    <!-- A right-click copies the hovered year; each figure is also a copy button. -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <svg
      ref="svg"
      :width="width"
      :height="HEIGHT"
      :viewBox="`0 0 ${width} ${HEIGHT}`"
      aria-hidden="true"
      @pointermove="onPointer"
      @pointerleave="active = null"
      @contextmenu="onCopy"
    >
      <line
        v-if="leadIn"
        class="sparkline-lead"
        :x1="PAD"
        :y1="leadIn.y"
        :x2="leadIn.x"
        :y2="leadIn.y"
        :stroke="colour"
        stroke-width="1"
        stroke-dasharray="1.5 3"
      />
      <polyline
        :points="points.map(point => `${point.x},${point.y}`).join(' ')"
        fill="none"
        :stroke="empty ? colour : 'var(--muted-foreground)'"
        stroke-width="1.5"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        v-for="(point, index) in ends"
        :key="index"
        class="sparkline-end"
        :cx="point.x"
        :cy="point.y"
        r="2.5"
        :fill="colour"
      />
      <circle
        v-if="activePoint"
        :cx="activePoint.x"
        :cy="activePoint.y"
        r="3"
        :fill="colour"
        stroke="var(--background)"
        stroke-width="1.5"
      />
    </svg>
    <span
      v-if="activePoint"
      class="sparkline-tip"
      role="status"
      :style="tipStyle"
    >
      <strong>{{ activePoint.item.year }}</strong>
      {{ formatStatHa(activePoint.item.km2) }} ha
      <template v-if="note">· {{ note }}</template>
    </span>
  </span>
</template>

<style scoped>
.sparkline {
  display: inline-flex;
  flex: none;
  cursor: crosshair;
}

.sparkline svg {
  overflow: visible;
}

.sparkline-lead {
  opacity: 0.8;
}

.sparkline-tip {
  position: fixed;
  z-index: 20;
  padding: 2px 6px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--background);
  color: var(--foreground);
  font-size: 11px;
  white-space: nowrap;
  pointer-events: none;
  transform: translate(-50%, -100%);
}

.sparkline-tip strong {
  font-weight: 600;
}
</style>
