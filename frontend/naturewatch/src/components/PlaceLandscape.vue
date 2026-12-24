<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { ChevronRight, Copy, Info, Leaf } from '@lucide/vue';
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuTrigger,
} from 'reka-ui';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import LayerIcon from '@/components/LayerIcon.vue';
import PlaceSparkline from '@/components/PlaceSparkline.vue';
import PlaceStatsChart from '@/components/PlaceStatsChart.vue';
import { timelineRange } from '@/catalog';
import useTimelineStore from '@/store/TimelineStore';
import { STATS_NOT_CALCULATED } from '@/places/display';
import { copiedMessage, copyFigure } from '@/places/copyFigure';
import {
  buildPlaceStats,
  copyHa,
  formatShare,
  formatStatHa,
  formatStatHaShort,
  INTACT_COLOUR,
  loadPlaceStats,
  statMethods,
  statSources,
  type PlaceStatRow,
  type StatKind,
  type StatSprout,
  type StatYear,
} from '@/places/stats';

/** One row of the list: Intact, or a layer with its kinds folded under it. */
interface LandscapeRow {
  key: string;
  label: string;
  colour: string;
  /** The map layer's icon name, or null for Intact's leaf. */
  icon: string | null;
  /** The All chart's part the row presses, or null when it is not drawn. */
  part: string | null;
  /** km² by year, for the line, or null for one figure. */
  series: StatYear[] | null;
  km2: number;
  note: string | null;
  kinds: StatKind[];
}

const props = defineProps<{
  placeId: string;
  /** The place's area, the share's whole where a layer has no valid area. */
  areaKm2: number | null;
  /** The place's citation, which ends the scrolling list. */
  source?: string;
}>();

const timeline = useTimelineStore();
/** A phone: the line column is narrower. */
const narrow = useMediaQuery('(max-width: 720px)');
const LINE_WIDTH = computed(() => (narrow.value ? 56 : 96));

const status = ref<'loading' | 'ok' | 'unconfigured' | 'error'>('loading');
const rows = ref<PlaceStatRow[]>([]);
const sprouts = ref<StatSprout[]>([]);

/** Read the place's stats. A later place's read wins. */
async function load(id: string) {
  status.value = 'loading';
  rows.value = [];
  sprouts.value = [];
  const result = await loadPlaceStats(id);
  if (id !== props.placeId) return;
  status.value = result.status;
  if (result.status !== 'ok') return;
  rows.value = result.rows;
  sprouts.value = result.sprouts;
}

watch(() => props.placeId, load, { immediate: true });

const stats = computed(() =>
  buildPlaceStats(rows.value, props.areaKm2, timelineRange.max)
);
const sources = computed(() => statSources(sprouts.value, rows.value));
const methods = computed(() => statMethods(rows.value));

/** All or Pressures only, and the part a row pressed: the chart draws it alone. */
const view = ref<'all' | 'pressures'>('all');
const focus = ref<string | null>(null);
/** The rows whose kinds are open. */
const open = ref(new Set<string>());

watch(
  () => props.placeId,
  () => {
    focus.value = null;
    open.value = new Set();
  }
);
/** Intact is not a pressure, so Pressures only lets it go. */
watch(view, value => {
  if (value === 'pressures' && focus.value === 'intact') focus.value = null;
});

/** The parts the All chart draws, by id. */
const parts = computed(
  () => new Set((stats.value?.dominant?.legend ?? []).map(item => item.id))
);

/**
 * The rows: Intact first, then the layers in the chart's order, each with its
 * kinds.
 */
const list = computed<LandscapeRow[]>(() => {
  const out: LandscapeRow[] = [];
  const intact = stats.value?.dominant?.intact ?? [];
  if (intact.length > 1)
    out.push({
      key: 'intact',
      label: 'Intact',
      colour: INTACT_COLOUR,
      icon: null,
      part: 'intact',
      series: intact,
      km2: intact[intact.length - 1].km2,
      note: null,
      kinds: [],
    });
  for (const section of stats.value?.sections ?? [])
    for (const theme of section.themes) {
      const series =
        theme.series && theme.series.length > 1 ? theme.series : null;
      const last = series?.[series.length - 1];
      out.push({
        key: theme.id,
        label: theme.label,
        colour: theme.colour,
        icon: section.icon,
        part: parts.value.has(section.id) ? section.id : null,
        series,
        km2: last ? last.km2 : theme.km2,
        note: theme.seriesNote,
        kinds: theme.kinds,
      });
    }
  return out;
});

/** The years every line shares: the earliest first year to the latest last year. */
const axis = computed(() => {
  const lines = list.value.flatMap(row => (row.series ? [row.series] : []));
  if (!lines.length) return null;
  return {
    first: Math.min(...lines.map(line => line[0].year)),
    last: Math.max(...lines.map(line => line[line.length - 1].year)),
  };
});
/** Room the sparkline leaves at its ends, as in `PlaceSparkline`. */
const PAD = 4;
/** x of a year in the line column, in px. */
function xOf(year: number): number {
  const range = axis.value;
  if (!range || range.last <= range.first) return PAD;
  return (
    PAD +
    ((year - range.first) / (range.last - range.first)) *
      (LINE_WIDTH.value - 2 * PAD)
  );
}
/** The rough width of a year label in the head, in px. */
const YEAR_LABEL = 22;
/**
 * The head's years over the lines: the first, 2015 when it falls between and
 * has room, and the last. Each sits over its place on the axis.
 */
const axisYears = computed(() => {
  const range = axis.value;
  if (!range) return [];
  const last = range.last > range.first ? range.last : null;
  const lastX = last === null ? null : xOf(last);
  const middleX = xOf(2015);
  const middle =
    range.first < 2015 &&
    lastX !== null &&
    range.last > 2015 &&
    middleX - YEAR_LABEL / 2 >= YEAR_LABEL + 4 &&
    middleX + YEAR_LABEL / 2 <= lastX - YEAR_LABEL / 2 - 4;
  return [
    { year: range.first, left: `${xOf(range.first)}px`, anchor: 'start' },
    ...(middle ? [{ year: 2015, left: `${middleX}px`, anchor: 'middle' }] : []),
    ...(last === null
      ? []
      : [{ year: last, left: `${lastX}px`, anchor: 'middle' }]),
  ];
});

/** A row the chart can draw alone. Under Pressures only, Intact cannot. */
function pressable(row: LandscapeRow): boolean {
  return row.part !== null && (view.value === 'all' || row.part !== 'intact');
}
/** Press a row to draw its part alone; press it again to draw them all. */
function press(row: LandscapeRow) {
  if (!pressable(row)) return;
  focus.value = focus.value === row.part ? null : row.part;
}
/** Fold a row's kinds open or shut. */
function toggleKinds(row: LandscapeRow) {
  const next = new Set(open.value);
  if (next.has(row.key)) next.delete(row.key);
  else next.add(row.key);
  open.value = next;
}
/** A row whose part is not drawn while another is pressed. */
function faint(row: LandscapeRow): boolean {
  return (
    focus.value !== null && row.part !== focus.value && row.key !== 'intact'
  );
}

/**
 * The figure under the pointer when the right button went down, which the
 * menu offers to copy. A figure, a pill or a line's hovered year carries its
 * bare number in `data-copy`. Anywhere else, the menu does not open.
 */
const copyValue = ref<string | null>(null);
const menuOpen = ref(false);
/**
 *
 */
function onPointerDown(event: PointerEvent) {
  if (event.button !== 2) return;
  const target = (event.target as Element | null)?.closest('[data-copy]');
  copyValue.value = target?.getAttribute('data-copy') || null;
}
/**
 *
 */
function onMenuOpen(value: boolean) {
  menuOpen.value = value && copyValue.value !== null;
}
</script>

<template>
  <div class="landscape">
    <p v-if="status === 'loading'" class="landscape-note">Loading the stats.</p>
    <p v-else-if="status === 'unconfigured'" class="landscape-note">
      The place store is not configured.
    </p>
    <p v-else-if="status === 'error'" class="landscape-note">
      The stats could not be loaded.
    </p>
    <p v-else-if="!stats" class="landscape-note">{{ STATS_NOT_CALCULATED }}</p>

    <template v-else>
      <PlaceStatsChart
        v-if="stats.charts.length || stats.dominant"
        v-model:view="view"
        class="landscape-chart"
        :charts="stats.charts"
        :dominant="stats.dominant"
        :focus="focus"
        :mark-year="timeline.activeYear"
      />

      <ContextMenuRoot :open="menuOpen" @update:open="onMenuOpen">
        <ContextMenuTrigger as-child>
          <div
            class="landscape-scroll"
            :style="{ '--line': `${LINE_WIDTH}px` }"
            @pointerdown.capture="onPointerDown"
          >
            <div class="landscape-head" aria-hidden="true">
              <div v-if="axisYears.length" class="landscape-row">
                <span />
                <span />
                <span class="landscape-axis">
                  <span
                    v-for="tick in axisYears"
                    :key="tick.year"
                    :class="`is-${tick.anchor}`"
                    :style="{ left: tick.left }"
                  >
                    {{ tick.year }}
                  </span>
                </span>
                <span />
              </div>
              <div class="landscape-row">
                <span />
                <span class="landscape-start">First</span>
                <span />
                <span class="landscape-end">Latest</span>
              </div>
            </div>

            <ul class="landscape-rows">
              <li
                v-for="row in list"
                :key="row.key"
                class="landscape-item"
                :class="{
                  'landscape-intact': row.key === 'intact',
                  'is-faint': faint(row),
                }"
              >
                <div
                  class="landscape-row"
                  :class="{ 'is-on': row.part !== null && row.part === focus }"
                >
                  <span class="landscape-name">
                    <component
                      :is="pressable(row) ? 'button' : 'span'"
                      :type="pressable(row) ? 'button' : undefined"
                      class="landscape-press"
                      :aria-pressed="
                        pressable(row) ? row.part === focus : undefined
                      "
                      :title="
                        pressable(row)
                          ? `Draw ${row.label} alone in the chart`
                          : undefined
                      "
                      @click="press(row)"
                    >
                      <Leaf
                        v-if="row.icon === null"
                        class="landscape-icon"
                        :size="15"
                        :stroke-width="1.9"
                        :color="row.colour"
                        aria-hidden="true"
                      />
                      <LayerIcon
                        v-else
                        class="landscape-icon"
                        :name="row.icon"
                        :size="15"
                        :style="{ color: row.colour }"
                      />
                      {{ row.label }}
                    </component>
                    <button
                      v-if="row.kinds.length"
                      type="button"
                      class="landscape-fold"
                      :class="{ 'is-open': open.has(row.key) }"
                      :aria-expanded="open.has(row.key)"
                      :aria-label="`${row.label} by kind`"
                      @click="toggleKinds(row)"
                    >
                      <ChevronRight :size="12" aria-hidden="true" />
                    </button>
                  </span>
                  <span v-if="row.series" class="landscape-start">
                    <span
                      class="landscape-figure"
                      :data-copy="copyHa(row.series[0].km2)"
                    >
                      {{ formatStatHaShort(row.series[0].km2) }}
                    </span>
                    <span
                      v-if="row.key === 'intact'"
                      class="landscape-pill"
                      :title="`Intact in ${row.series[0].year}`"
                      :data-copy="formatShare(row.series[0].share ?? 0)"
                    >
                      {{ formatShare(row.series[0].share ?? 0) }}%
                    </span>
                  </span>
                  <span v-else />
                  <span class="landscape-line">
                    <PlaceSparkline
                      v-if="row.series"
                      :years="row.series"
                      :colour="row.colour"
                      :note="row.note"
                      :axis="axis"
                      :width="LINE_WIDTH"
                    />
                  </span>
                  <span class="landscape-end">
                    <span class="landscape-figure" :data-copy="copyHa(row.km2)">
                      {{ formatStatHaShort(row.km2) }} ha
                    </span>
                    <span
                      v-if="row.key === 'intact' && row.series"
                      class="landscape-pill"
                      :title="`Intact in ${row.series[row.series.length - 1].year}`"
                      :data-copy="
                        formatShare(
                          row.series[row.series.length - 1].share ?? 0
                        )
                      "
                    >
                      {{
                        formatShare(
                          row.series[row.series.length - 1].share ?? 0
                        )
                      }}%
                    </span>
                  </span>
                </div>
                <ul v-if="open.has(row.key)" class="landscape-kinds">
                  <li
                    v-for="kind in row.kinds"
                    :key="kind.id"
                    class="landscape-row"
                  >
                    <span class="landscape-kind-name">{{ kind.label }}</span>
                    <span />
                    <span />
                    <span class="landscape-end">
                      <span
                        class="landscape-figure"
                        :data-copy="copyHa(kind.km2)"
                      >
                        {{ formatStatHa(kind.km2) }} ha
                      </span>
                    </span>
                  </li>
                </ul>
              </li>
            </ul>

            <div class="landscape-foot">
              <Popover>
                <PopoverTrigger as-child>
                  <button
                    type="button"
                    class="landscape-info"
                    aria-label="Sources and method"
                  >
                    <Info aria-hidden="true" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  side="top"
                  align="end"
                  :collision-padding="12"
                  class="landscape-sources nw:z-[1200] nw:w-80 nw:gap-2 nw:shadow-none"
                  aria-label="Sources and method"
                >
                  <p class="landscape-sources-title">
                    How the figures are counted
                  </p>
                  <p v-for="method in methods" :key="method.id">
                    {{ method.text }}
                  </p>
                  <p>
                    Lines and points, such as roads and wells, count as the
                    ground of the map’s 28 m pixels they cross, not as a length
                    or a number of sites.
                  </p>
                  <p v-if="stats.dominant">
                    <strong>All</strong>
                    gives each pixel its first pressure, in this order: built,
                    mines, oil and gas sites, power sites, dams, roads,
                    railways, power lines, pipelines, water works, cropland,
                    tree loss since 2001. A pixel with none of them, open water
                    included, is Intact.
                  </p>
                  <p>
                    A line runs from its first year to its latest. Tree loss
                    adds up from 2001. A hatched year repeats a layer’s nearest
                    data year.
                  </p>
                  <p class="landscape-method-id">
                    Method {{ methods.map(method => method.id).join(', ') }}
                  </p>
                  <p class="landscape-sources-title is-sources">Sources</p>
                  <ul>
                    <li v-for="item in sources" :key="item.title">
                      <a
                        v-if="item.url"
                        :href="item.url"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {{ item.title }}
                      </a>
                      <span v-else class="landscape-source-title">
                        {{ item.title }}
                      </span>
                      <span class="landscape-source-use">
                        {{ item.layers.join(', ') }}
                        <template v-if="item.note">· {{ item.note }}</template>
                      </span>
                    </li>
                  </ul>
                </PopoverContent>
              </Popover>
            </div>
            <p v-if="source" class="landscape-citation">{{ source }}</p>
          </div>
        </ContextMenuTrigger>
        <ContextMenuPortal>
          <ContextMenuContent class="landscape-menu nw" :collision-padding="8">
            <ContextMenuItem
              class="landscape-menu-item"
              @select="copyValue !== null && copyFigure(copyValue)"
            >
              <Copy :size="14" aria-hidden="true" />
              Copy {{ copyValue }}
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenuPortal>
      </ContextMenuRoot>

      <p v-if="copiedMessage" class="landscape-copied" role="status">
        {{ copiedMessage }}
      </p>
    </template>
    <p v-if="source && (status !== 'ok' || !stats)" class="landscape-citation">
      {{ source }}
    </p>
  </div>
</template>

<style scoped>
.landscape {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  overflow-x: hidden;
}

.landscape-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted-foreground);
}

.landscape-chart {
  flex: none;
}

/*
 * The table of rows: on a wide screen only it scrolls, under the fixed chart,
 * and never sideways. Its padding leaves room for a pressed row's background.
 */
.landscape-scroll {
  flex: 1 1 auto;
  min-height: 0;
  margin: 0 -4px;
  padding: 0 4px;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

/* Fixed columns, so the heads line up with the rows below them. */
.landscape-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px var(--line, 96px) 64px;
  column-gap: 6px;
  align-items: center;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

/* The heads stay over the rows as they scroll. */
.landscape-head {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-bottom: 2px;
  background: var(--background);
  font-size: 11px;
  color: var(--muted-foreground);
}

.landscape-axis {
  position: relative;
  height: 14px;
}

.landscape-axis span {
  position: absolute;
  top: 0;
  font-size: 10px;
}

.landscape-axis .is-middle {
  transform: translateX(-50%);
}

.landscape-axis .is-start {
  transform: translateX(-4px);
}

.landscape-rows,
.landscape-kinds {
  margin: 0;
  padding: 0;
  list-style: none;
}

.landscape-item + .landscape-item {
  border-top: 1px solid var(--border);
}

.landscape-item > .landscape-row {
  min-height: 34px;
  padding: 4px;
  margin: 0 -4px;
  border-radius: 6px;
}

.landscape-item > .landscape-row.is-on {
  background: var(--on);
}

/* Dimmed by colour at once, without a fade, as the legend chips were. */
.landscape-item.is-faint .landscape-row {
  color: color-mix(in srgb, var(--foreground) 40%, transparent);
}

.landscape-item.is-faint :deep(svg) {
  opacity: 0.4;
}

/* Intact is not a pressure: a heavier rule and a gap set it apart. */
.landscape-intact {
  margin-bottom: 8px;
  border-bottom: 2px solid
    color-mix(in srgb, var(--muted-foreground) 45%, transparent);
}

.landscape-intact > .landscape-row {
  padding-bottom: 6px;
}

.landscape-intact + .landscape-item {
  border-top: 0;
}

.landscape-name {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.landscape-press {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
}

button.landscape-press {
  cursor: pointer;
}

.landscape-icon {
  flex: none;
}

.landscape-fold {
  display: grid;
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: none;
  color: var(--muted-foreground);
  cursor: pointer;
}

.landscape-fold svg {
  transition: none;
}

.landscape-fold.is-open svg {
  transform: rotate(90deg);
}

.landscape-start,
.landscape-end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  white-space: nowrap;
}

.landscape-start {
  color: var(--muted-foreground);
}

.landscape-line {
  position: relative;
  display: flex;
}

.landscape-figure {
  border-radius: 3px;
}

.landscape-figure:hover {
  background: var(--on);
}

/* Intact's share in its first and latest year, under its two figures. */
.landscape-pill {
  padding: 2px 5px;
  border: 1px solid color-mix(in srgb, #a3ad8e 55%, white);
  border-radius: 999px;
  background: color-mix(in srgb, #a3ad8e 18%, white);
  color: #4d5540;
  font-size: 10px;
  line-height: 1;
}

.landscape-kinds .landscape-row {
  padding: 1px 0;
  font-size: 12px;
  color: var(--muted-foreground);
}

.landscape-kind-name {
  padding-left: 21px;
}

.landscape-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

/* The place's citation ends the list and scrolls with it. */
.landscape-citation {
  margin: 8px 0 4px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted-foreground);
}

.landscape-info {
  display: grid;
  flex: none;
  width: 22px;
  height: 22px;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #f8f9f9;
  color: #3a3935;
}

.landscape-info svg {
  width: 12px;
  height: 12px;
}

.landscape-info[aria-expanded='true'] {
  background: var(--on);
}

.landscape-copied {
  position: sticky;
  bottom: 8px;
  align-self: flex-start;
  margin: 8px 0 0;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--foreground);
  color: var(--background);
  font-size: 12px;
}
</style>

<!-- The sources and the copy menu open outside the tab, so these are not scoped. -->
<style>
.landscape-menu {
  z-index: 1300;
  min-width: 120px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font-size: 13px;
}

.landscape-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  outline: none;
  cursor: pointer;
  font-variant-numeric: tabular-nums;
}

.landscape-menu-item[data-highlighted] {
  background: var(--on);
}

.landscape-sources {
  max-height: min(60vh, 520px);
  overflow-y: auto;
  color: var(--foreground);
}

.landscape-sources p {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
}

.landscape-sources strong {
  font-weight: 500;
}

.landscape-sources .landscape-sources-title {
  font-size: 13px;
  font-weight: 500;
}

.landscape-sources .landscape-sources-title.is-sources {
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.landscape-sources .landscape-method-id {
  font-size: 11px;
  color: var(--muted-foreground);
}

.landscape-sources ul {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11px;
  line-height: 1.4;
}

.landscape-sources li {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.landscape-sources a {
  color: inherit;
  text-decoration: underline;
}

.landscape-source-use {
  color: var(--muted-foreground);
}
</style>
