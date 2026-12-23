<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import PlaceDominantChart from '@/components/PlaceDominantChart.vue';
import PlaceSparkline from '@/components/PlaceSparkline.vue';
import PlaceYearChart from '@/components/PlaceYearChart.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import {
  OLD_GROWTH_COLOUR,
  formatShare,
  type DominantChart,
  type StatChart,
} from '@/places/stats';

const props = defineProps<{
  /** The pressures with years, such as Crops and Tree loss. */
  charts: StatChart[];
  /** The dominant pressure, when the place has its rows. */
  dominant: DominantChart | null;
  /** The timeline's year, marked on the chart. */
  markYear: number;
}>();

/**
 * All: the whole place by first pressure. Pressures: the pressures only, or
 * one of them when its button is on. Without dominant-pressure rows there is
 * no All, and one pressure is always shown.
 */
const view = ref<'all' | 'pressures'>('all');
/** Clicking the chosen view again keeps it: one view is always chosen. */
const viewModel = computed({
  get: () => view.value,
  set: (value: unknown) => {
    if (value === 'all' || value === 'pressures') view.value = value;
  },
});

/** The pressure whose own chart is shown, or null for them all together. */
const focusId = ref<string | null>(
  props.dominant ? null : (props.charts[0]?.id ?? null)
);
const focused = computed(
  () => props.charts.find(item => item.id === focusId.value) ?? null
);
watch(
  () => props.charts.map(item => item.id).join(),
  () => {
    if (focusId.value && !focused.value)
      focusId.value = props.dominant ? null : (props.charts[0]?.id ?? null);
  }
);

/** A pressure's button turns its chart on, or off again to show them all. */
function toggle(id: string) {
  focusId.value = focusId.value === id && props.dominant ? null : id;
}

/** What the plot shows. */
const shown = computed<
  | { kind: 'dominant'; scale: 'whole' | 'pressures' }
  | { kind: 'year'; chart: StatChart }
  | null
>(() => {
  if (props.dominant && view.value === 'all')
    return { kind: 'dominant', scale: 'whole' };
  if (focused.value) return { kind: 'year', chart: focused.value };
  if (props.dominant) return { kind: 'dominant', scale: 'pressures' };
  return null;
});

/** The pressure buttons show in Pressures only, or always without All. */
const buttonsShown = computed(
  () => !props.dominant || view.value === 'pressures'
);

/** A pressure chart's id as the dominant pressure's segment id. */
const SEGMENT_OF: Record<string, string> = {
  crops: 'cropland',
  tree_loss: 'treeloss',
};

/**
 * The legend lists every part the place has, so it keeps its height. The parts
 * the plot does not draw are faint.
 */
const legend = computed(() =>
  (props.dominant?.legend ?? []).map(item => ({
    ...item,
    drawn:
      shown.value?.kind === 'year'
        ? SEGMENT_OF[shown.value.chart.id] === item.id
        : shown.value?.kind === 'dominant' &&
          (shown.value.scale === 'whole' || item.pressure),
  }))
);

/** Old-growth in the timeline's year, or the nearest year with data. */
const oldGrowthYear = computed(() => {
  const years = props.dominant?.oldGrowth ?? [];
  if (!years.length) return null;
  return (
    years.find(item => item.year === props.markYear) ??
    (props.markYear < years[0].year ? years[0] : years[years.length - 1])
  );
});
</script>

<template>
  <div v-if="dominant || charts.length" class="stats-chart">
    <SegmentedControl
      v-if="dominant"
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

    <!-- The row keeps its height when hidden, so the plot does not move. -->
    <div
      v-if="charts.length"
      class="stats-chart-types"
      :class="{ 'is-hidden': !buttonsShown }"
      role="group"
      aria-label="Pressure"
      :aria-hidden="!buttonsShown"
    >
      <button
        v-for="item in charts"
        :key="item.id"
        type="button"
        class="map-control stats-chart-type"
        :class="{ 'is-on': item.id === focusId }"
        :aria-pressed="item.id === focusId"
        :tabindex="buttonsShown ? undefined : -1"
        @click="toggle(item.id)"
      >
        <span class="stats-chart-key" :style="{ background: item.colour }" />
        {{ item.label }}
      </button>
    </div>

    <PlaceDominantChart
      v-if="shown?.kind === 'dominant' && dominant"
      :dominant="dominant"
      :mark-year="markYear"
      :scale="shown.scale"
    />
    <PlaceYearChart
      v-else-if="shown?.kind === 'year'"
      :chart="shown.chart"
      :mark-year="markYear"
    />

    <ul v-if="dominant" class="stats-chart-legend" aria-label="Legend">
      <li
        v-for="item in legend"
        :key="item.id"
        :class="{ 'is-faint': !item.drawn }"
      >
        <span class="stats-chart-swatch" :style="{ background: item.colour }" />
        {{ item.label }}
      </li>
      <li>
        <span class="stats-chart-swatch is-carried-key" />
        Carried from another year
      </li>
    </ul>

    <p v-if="oldGrowthYear" class="stats-chart-old-growth">
      Old-growth
      <PlaceSparkline
        :years="dominant?.oldGrowth ?? []"
        :mark-year="oldGrowthYear.year"
        :colour="OLD_GROWTH_COLOUR"
      />
      <strong v-if="oldGrowthYear.share !== null">
        {{ formatShare(oldGrowthYear.share) }}%
      </strong>
    </p>
  </div>
</template>

<style scoped>
.stats-chart {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.stats-chart-view {
  align-self: flex-start;
}

.stats-chart-types {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stats-chart-types.is-hidden {
  visibility: hidden;
}

.stats-chart-key {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.stats-chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  color: var(--muted-foreground);
}

.stats-chart-legend li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  transition: opacity 150ms;
}

.stats-chart-legend li.is-faint {
  opacity: 0.35;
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

.stats-chart-old-growth {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 12px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.stats-chart-old-growth strong {
  font-weight: 500;
  color: var(--foreground);
}
</style>
