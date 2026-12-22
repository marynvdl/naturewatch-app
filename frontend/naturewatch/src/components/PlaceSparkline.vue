<script setup lang="ts">
import { computed } from 'vue';
import type { StatYear } from '@/places/stats';

const props = defineProps<{
  years: StatYear[];
  /** The year marked with a dot in the layer's colour. */
  markYear: number | null;
  colour: string;
}>();

const WIDTH = 64;
const HEIGHT = 20;
/** Room for the dot at the edges. */
const PAD = 4;

const points = computed(() => {
  const max = Math.max(...props.years.map(item => item.km2), 0);
  const step =
    props.years.length > 1 ? (WIDTH - 2 * PAD) / (props.years.length - 1) : 0;
  return props.years.map((item, index) => ({
    year: item.year,
    x: PAD + index * step,
    y: HEIGHT - PAD - (max > 0 ? (item.km2 / max) * (HEIGHT - 2 * PAD) : 0),
  }));
});
const mark = computed(
  () => points.value.find(point => point.year === props.markYear) ?? null
);
</script>

<template>
  <svg
    class="sparkline"
    :width="WIDTH"
    :height="HEIGHT"
    :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
    aria-hidden="true"
  >
    <polyline
      :points="points.map(point => `${point.x},${point.y}`).join(' ')"
      fill="none"
      stroke="var(--muted-foreground)"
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
</template>

<style scoped>
.sparkline {
  flex: none;
  overflow: visible;
}
</style>
