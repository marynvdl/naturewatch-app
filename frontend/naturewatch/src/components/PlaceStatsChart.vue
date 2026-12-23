<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Table2 } from '@lucide/vue';
import LayerIcon from '@/components/LayerIcon.vue';
import PlaceDominantChart from '@/components/PlaceDominantChart.vue';
import PlaceDominantTable from '@/components/PlaceDominantTable.vue';
import PlaceYearChart from '@/components/PlaceYearChart.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import { Toggle } from '@/components/ui/toggle';
import type { DominantChart, StatChart } from '@/places/stats';

const props = defineProps<{
  /** The pressures with years, shown when the place has no dominant pressure. */
  charts: StatChart[];
  /** The dominant pressure, when the place has its rows. */
  dominant: DominantChart | null;
  /** The timeline's year, marked on the chart. */
  markYear: number;
}>();

/** All: the whole place by first pressure. Pressures: the pressures only. */
const view = ref<'all' | 'pressures'>('all');
/** Clicking the chosen view again keeps it: one view is always chosen. */
const viewModel = computed({
  get: () => view.value,
  set: (value: unknown) => {
    if (value === 'all' || value === 'pressures') view.value = value;
  },
});

/** The table in place of the plot. */
const table = ref(false);

/**
 * Under Pressures only, the pressure whose legend chip is on: the plot shows
 * it alone. Null shows them all.
 */
const focusId = ref<string | null>(null);
watch(view, () => {
  focusId.value = null;
});
watch(
  () => props.dominant?.legend.map(item => item.id).join(),
  () => {
    if (!props.dominant?.legend.some(item => item.id === focusId.value))
      focusId.value = null;
  }
);

/** A pressure's chip turns it on, or off again to show them all. */
function toggle(id: string) {
  focusId.value = focusId.value === id ? null : id;
}

/** Without the dominant pressure, the chosen chart of years. */
const yearId = ref<string | null>(props.charts[0]?.id ?? null);
const yearChart = computed(
  () =>
    props.charts.find(item => item.id === yearId.value) ??
    props.charts[0] ??
    null
);

const scale = computed(() => (view.value === 'all' ? 'whole' : 'pressures'));
const filtering = computed(() => view.value === 'pressures');

/**
 * The legend lists every part the place has, in both views, so it keeps its
 * place. A part the plot does not draw is faint.
 */
const legend = computed(() =>
  (props.dominant?.legend ?? []).map(item => ({
    ...item,
    drawn:
      view.value === 'all' ||
      (item.pressure && (focusId.value === null || focusId.value === item.id)),
  }))
);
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
        <SegmentedControlItem value="all">All</SegmentedControlItem>
        <SegmentedControlItem value="pressures">
          Pressures only
        </SegmentedControlItem>
      </SegmentedControl>
      <Toggle
        v-model="table"
        variant="outline"
        size="sm"
        aria-label="Table"
        title="Table"
      >
        <Table2 aria-hidden="true" />
      </Toggle>
    </div>

    <template v-if="dominant">
      <PlaceDominantTable
        v-if="table"
        :dominant="dominant"
        :scale="scale"
        :only="focusId"
      />
      <PlaceDominantChart
        v-else
        :dominant="dominant"
        :mark-year="markYear"
        :scale="scale"
        :only="focusId"
      />

      <ul class="stats-chart-legend" aria-label="Legend">
        <li
          v-for="item in legend"
          :key="item.id"
          :class="{ 'is-faint': !item.drawn }"
        >
          <button
            v-if="filtering && item.pressure"
            type="button"
            class="stats-chart-chip"
            :class="{ 'is-on': item.id === focusId }"
            :aria-pressed="item.id === focusId"
            @click="toggle(item.id)"
          >
            <span
              class="stats-chart-swatch"
              :style="{ background: item.colour }"
            />
            <LayerIcon v-if="item.icon" :name="item.icon" :size="12" />
            {{ item.label }}
          </button>
          <span v-else class="stats-chart-chip">
            <span
              class="stats-chart-swatch"
              :style="{ background: item.colour }"
            />
            <LayerIcon v-if="item.icon" :name="item.icon" :size="12" />
            {{ item.label }}
          </span>
        </li>
        <li>
          <span class="stats-chart-chip">
            <span class="stats-chart-swatch is-carried-key" />
            Carried from another year
          </span>
        </li>
      </ul>
    </template>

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

.stats-chart-legend li {
  display: inline-flex;
  transition: opacity 150ms;
}

.stats-chart-legend li.is-faint {
  opacity: 0.35;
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
    var(--muted-foreground) 0 2px,
    var(--background) 2px 4px
  );
}
</style>
