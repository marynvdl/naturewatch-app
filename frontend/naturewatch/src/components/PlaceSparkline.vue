<script setup lang="ts">
import { computed, ref } from 'vue';
import { columnAt, sparklinePoints } from '@/places/chartGeometry';
import { formatStatHa, type StatYear } from '@/places/stats';

const props = defineProps<{
  years: StatYear[];
  /** The part's colour, for the end dots. */
  colour: string;
  /** What the line shows, on hover, when it is not the row's own figure. */
  note?: string | null;
}>();

const WIDTH = 64;
const HEIGHT = 20;
/** Room for the dots at the edges. */
const PAD = 4;

const points = computed(() => {
  const at = sparklinePoints(
    props.years.map(item => item.km2),
    { width: WIDTH, height: HEIGHT, pad: PAD }
  );
  return props.years.map((item, index) => ({ item, ...at[index] }));
});
/** With nothing in any year, the line lies on the baseline in the part's colour. */
const empty = computed(() => props.years.every(item => item.km2 <= 0));
const ends = computed(() => {
  const list = points.value;
  return list.length ? [list[0], list[list.length - 1]] : [];
});

/** The year under the pointer, or null. */
const active = ref<number | null>(null);
const activePoint = computed(() =>
  active.value === null ? null : (points.value[active.value] ?? null)
);
const svg = ref<SVGSVGElement | null>(null);

/** The pointer picks the nearest year. */
function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  active.value = columnAt(
    event.clientX - box.left,
    box.width,
    points.value.length
  );
}

/** The hover is fixed to the window, so the tab's scrolling box does not clip it. */
const tipStyle = computed(() => {
  if (!activePoint.value || !svg.value) return {};
  const box = svg.value.getBoundingClientRect();
  return {
    left: `${box.left + (activePoint.value.x / WIDTH) * box.width}px`,
    top: `${box.top - 6}px`,
  };
});

const label = computed(() => {
  const [first, last] = ends.value;
  if (!first || !last) return undefined;
  const range = `${first.item.year} to ${last.item.year}`;
  return props.note ? `${range}, ${props.note.toLowerCase()}` : range;
});
</script>

<template>
  <span
    class="sparkline"
    role="img"
    :aria-label="label"
    @pointermove="onPointer"
    @pointerleave="active = null"
  >
    <svg
      ref="svg"
      :width="WIDTH"
      :height="HEIGHT"
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      aria-hidden="true"
    >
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
