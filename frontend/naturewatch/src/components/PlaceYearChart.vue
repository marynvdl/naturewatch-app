<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { columnAt, columnCentre, tipPlacement } from '@/places/chartGeometry';
import { formatShare, formatStatHa, type StatChart } from '@/places/stats';

const props = defineProps<{
  chart: StatChart;
  /** The timeline's year, marked on the chart. */
  markYear: number;
}>();

const chart = computed(() => props.chart);

/** The bar under the pointer or the keyboard, or null. */
const active = ref<number | null>(null);
watch(
  () => props.chart.id,
  () => {
    active.value = null;
  }
);

const max = computed(() =>
  Math.max(...(chart.value?.years.map(item => item.km2) ?? [0]), 0)
);
const bars = computed(() =>
  (chart.value?.years ?? []).map(item => ({
    ...item,
    height: max.value > 0 ? (item.km2 / max.value) * 100 : 0,
    marked: item.year === props.markYear,
  }))
);
const activeBar = computed(() =>
  active.value === null ? null : (bars.value[active.value] ?? null)
);

/** The timeline's bar, read by a screen reader before a year is chosen. */
const markedBar = computed(() => bars.value.find(bar => bar.marked) ?? null);
const valueText = computed(() => {
  const bar = activeBar.value ?? markedBar.value;
  if (!bar) return undefined;
  const carried =
    bar.carriedFrom === null ? '' : `, carried from ${bar.carriedFrom}`;
  return `${bar.year}: ${describe(bar)}${carried}`;
});

/** The bar under the pointer: the plot is split into one column a year. */
function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  const at = columnAt(event.clientX - box.left, box.width, bars.value.length);
  if (at !== null) active.value = at;
}

/** Where a bar's centre is, in percent of the plot's width. */
function centre(index: number): number {
  return columnCentre(index, bars.value.length);
}

/** The hover sits over its bar, kept inside the plot at the edges. */
const tipStyle = computed(() =>
  active.value === null ? {} : tipPlacement(centre(active.value))
);

/** The marked year's label, when it is not next to the first or last year. */
const markLabel = computed(() => {
  const index = bars.value.findIndex(bar => bar.marked);
  const at = index < 0 ? -1 : centre(index);
  return at >= 15 && at <= 85
    ? { year: bars.value[index].year, left: `${at}%` }
    : null;
});

/** Move between bars with the arrow keys, as the profile's tabs do. */
function onKey(event: KeyboardEvent) {
  const count = bars.value.length;
  if (!count) return;
  const step =
    event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const from =
    active.value ??
    Math.max(
      bars.value.findIndex(bar => bar.marked),
      step > 0 ? -1 : count
    );
  active.value = Math.min(count - 1, Math.max(0, from + step));
}

/** Text for one bar, in the hover and for screen readers. */
function describe(bar: (typeof bars.value)[number]): string {
  const share = bar.share === null ? '' : ` · ${formatShare(bar.share)}%`;
  return `${formatStatHa(bar.km2)} ha${share}`;
}
</script>

<template>
  <div class="stats-chart-root">
    <div class="stats-chart-plot">
      <span class="stats-chart-max">{{ formatStatHa(max) }} ha</span>
      <div
        class="stats-chart-bars"
        role="slider"
        tabindex="0"
        :aria-label="`${chart.label} by year`"
        :aria-valuemin="bars[0]?.year"
        :aria-valuemax="bars[bars.length - 1]?.year"
        :aria-valuenow="(activeBar ?? markedBar)?.year"
        :aria-valuetext="valueText"
        @keydown="onKey"
        @blur="active = null"
        @pointermove="onPointer"
        @pointerleave="active = null"
      >
        <div
          v-for="(bar, index) in bars"
          :key="bar.year"
          class="stats-chart-slot"
          :class="{ 'is-active': active === index }"
        >
          <span
            class="stats-chart-bar"
            :class="{
              'is-marked': bar.marked,
              'is-carried': bar.carriedFrom !== null,
              'is-zero': bar.km2 <= 0,
            }"
            :style="{
              height: `${bar.height}%`,
              background: chart.colour,
            }"
          />
        </div>
        <div
          v-if="activeBar"
          class="stats-chart-tip"
          role="status"
          :style="tipStyle"
        >
          <strong>{{ activeBar.year }}</strong>
          {{ describe(activeBar) }}
          <span
            v-if="activeBar.carriedFrom !== null"
            class="stats-chart-carried"
          >
            Carried from {{ activeBar.carriedFrom }}
          </span>
        </div>
      </div>
      <div class="stats-chart-years" aria-hidden="true">
        <span>{{ bars[0]?.year }}</span>
        <span
          v-if="markLabel"
          class="stats-chart-mark"
          :style="{ left: markLabel.left }"
        >
          {{ markLabel.year }}
        </span>
        <span>{{ bars[bars.length - 1]?.year }}</span>
      </div>
    </div>

    <!-- A table does not shrink to 1px, so a box hides it. -->
    <div class="sr-only">
      <table>
        <caption>
          {{ chart.label }}
          by year
        </caption>
        <thead>
          <tr>
            <th scope="col">Year</th>
            <th scope="col">Area and share</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="bar in bars" :key="bar.year">
            <th scope="row">{{ bar.year }}</th>
            <td>
              {{ describe(bar) }}
              <template v-if="bar.carriedFrom !== null">
                (carried from {{ bar.carriedFrom }})
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<style scoped>
.stats-chart-plot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.stats-chart-bars {
  position: relative;
  display: flex;
  align-items: flex-end;
  height: 96px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.stats-chart-bars:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 2px;
}

/* The slot is the hover target: the whole column, wider than the bar. */
.stats-chart-slot {
  display: flex;
  flex: 1 1 0;
  justify-content: center;
  align-items: flex-end;
  height: 100%;
  padding: 0 1px;
}

.stats-chart-bar {
  width: 100%;
  max-width: 24px;
  border-radius: 4px 4px 0 0;
  opacity: 0.55;
}

/* A year at 0: a thin line at the baseline, so the plot is not blank. */
.stats-chart-bar.is-zero {
  height: 2px !important;
  border-radius: 0;
}

.stats-chart-bar.is-marked,
.stats-chart-slot.is-active .stats-chart-bar {
  opacity: 1;
}

.stats-chart-bar.is-carried {
  opacity: 0.25;
  background-image: repeating-linear-gradient(
    45deg,
    transparent 0 3px,
    var(--background) 3px 5px
  ) !important;
}

.stats-chart-slot.is-active .stats-chart-bar.is-carried {
  opacity: 0.5;
}

.stats-chart-years {
  position: relative;
  display: flex;
  justify-content: space-between;
  margin-top: 4px;
}

.stats-chart-mark {
  position: absolute;
  top: 0;
  color: var(--foreground);
  font-weight: 500;
  transform: translateX(-50%);
}

.stats-chart-tip {
  position: absolute;
  top: calc(100% + 4px);
  z-index: 1;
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

.stats-chart-carried {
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
