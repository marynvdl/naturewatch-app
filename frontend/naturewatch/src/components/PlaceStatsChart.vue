<script setup lang="ts">
import { computed, ref } from 'vue';
import PlaceDominantChart from '@/components/PlaceDominantChart.vue';
import PlaceYearChart from '@/components/PlaceYearChart.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import type { DominantChart, StatChart } from '@/places/stats';

const props = defineProps<{
  /** The pressures with years, shown when the place has no dominant pressure. */
  charts: StatChart[];
  /** The dominant pressure, when the place has its rows. */
  dominant: DominantChart | null;
  /** The timeline's year, marked on the chart. */
  markYear: number;
  /** The part the tab's rows pressed, drawn alone, or null. */
  focus?: string | null;
}>();

/** A view button was pressed, the chosen one too: the rows' filter resets. */
const emit = defineEmits<{ reset: [] }>();

/** All: the whole place by first pressure. Pressures: the pressures only. */
const view = defineModel<'all' | 'pressures'>('view', { default: 'all' });
/** Clicking the chosen view again keeps it: one view is always chosen. */
const viewModel = computed({
  get: () => view.value,
  set: (value: unknown) => {
    if (value === 'all' || value === 'pressures') view.value = value;
  },
});

/** Without the dominant pressure, the chosen chart of years. */
const yearId = ref<string | null>(props.charts[0]?.id ?? null);
const yearChart = computed(
  () =>
    props.charts.find(item => item.id === yearId.value) ??
    props.charts[0] ??
    null
);

const scale = computed(() => (view.value === 'all' ? 'whole' : 'pressures'));
</script>

<template>
  <div v-if="dominant || charts.length" class="stats-chart">
    <div v-if="dominant" class="stats-chart-head">
      <SegmentedControl
        v-model="viewModel"
        type="single"
        variant="outline"
        size="sm"
        aria-label="Chart"
        class="stats-chart-view"
      >
        <SegmentedControlItem value="all" @click="emit('reset')">
          All
        </SegmentedControlItem>
        <SegmentedControlItem value="pressures" @click="emit('reset')">
          Pressures only
        </SegmentedControlItem>
      </SegmentedControl>
      <span class="stats-chart-key">
        <span class="stats-chart-swatch is-carried-key" />
        Carried from another year
      </span>
    </div>

    <PlaceDominantChart
      v-if="dominant"
      :dominant="dominant"
      :mark-year="markYear"
      :scale="scale"
      :only="focus ?? null"
    />

    <template v-else-if="yearChart">
      <PlaceYearChart :chart="yearChart" :mark-year="markYear" />
      <ul class="stats-chart-legend" aria-label="Pressure">
        <li v-for="item in charts" :key="item.id">
          <button
            type="button"
            class="stats-chart-chip"
            :class="{ 'is-on': item.id === yearChart.id }"
            :aria-pressed="item.id === yearChart.id"
            @click="yearId = item.id"
          >
            <span
              class="stats-chart-swatch"
              :style="{ background: item.colour }"
            />
            {{ item.label }}
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.stats-chart {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stats-chart-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stats-chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: var(--muted-foreground);
}

.stats-chart-key {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--muted-foreground);
  white-space: nowrap;
}

.stats-chart-legend li {
  display: inline-flex;
}

/* A chip is the same size as a span and as a button, so nothing moves. */
.stats-chart-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: none;
  color: inherit;
  font: inherit;
  white-space: nowrap;
}

button.stats-chart-chip {
  border-color: var(--border);
  color: var(--foreground);
  cursor: pointer;
}

button.stats-chart-chip:hover {
  background: var(--muted);
}

button.stats-chart-chip.is-on {
  background: var(--on);
  border-color: var(--on);
}

.stats-chart-swatch {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.is-carried-key {
  background: repeating-linear-gradient(
    45deg,
    color-mix(in srgb, var(--muted-foreground) 45%, transparent) 0 1px,
    transparent 1px 3px
  );
}
</style>
