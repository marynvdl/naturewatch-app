<script setup lang="ts">
import { computed } from 'vue';
import { sparklinePoints } from '@/places/chartGeometry';
import type { StatYear } from '@/places/stats';

const props = defineProps<{
  years: StatYear[];
  /** The year marked with a dot in the layer's colour. */
  markYear: number | null;
  colour: string;
  /** What the line shows, on hover, when it is not the row's own figure. */
  note?: string | null;
}>();

const WIDTH = 64;
const HEIGHT = 20;
/** Room for the dot at the edges. */
const PAD = 4;

const points = computed(() => {
  const at = sparklinePoints(
    props.years.map(item => item.km2),
    { width: WIDTH, height: HEIGHT, pad: PAD }
  );
  return props.years.map((item, index) => ({ year: item.year, ...at[index] }));
});
/** With nothing in any year, the line lies on the baseline in the layer's colour. */
const empty = computed(() => props.years.every(item => item.km2 <= 0));
const mark = computed(
  () => points.value.find(point => point.year === props.markYear) ?? null
);
</script>

<template>
  <span class="sparkline" :title="note ?? undefined">
    <svg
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
        v-if="mark"
        :cx="mark.x"
        :cy="mark.y"
        r="3"
        :fill="colour"
        stroke="var(--background)"
        stroke-width="1.5"
      />
    </svg>
    <span v-if="note" class="sr-only">{{ note }}</span>
  </span>
</template>

<style scoped>
.sparkline {
  display: inline-flex;
  flex: none;
}

.sparkline svg {
  overflow: visible;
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
