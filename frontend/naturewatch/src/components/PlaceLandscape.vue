<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { ChevronRight, Info, Leaf } from '@lucide/vue';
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

/** The pill's width in px, and the room kept between two pills. */
const PILL = 34;
const PILL_GAP = 4;
/** The First column and its gap, in px, as in the grid below. */
const FIRST_COLUMN = 46;
/** Intact's first and latest share, in pills under its line's ends that never overlap. */
const intactPills = computed(() => {
  const line = list.value.find(row => row.key === 'intact')?.series;
  if (!line || line.length < 2) return [];
  const first = line[0];
  const last = line[line.length - 1];
  // Under its row's figures, which leave room below them, a pill may reach
  // into the columns beside the line.
  const lastLeft = xOf(last.year) - PILL / 2;
  const firstLeft = Math.max(
    -FIRST_COLUMN,
    Math.min(xOf(first.year) - PILL / 2, lastLeft - PILL - PILL_GAP)
  );
  return [
    { item: first, left: `${firstLeft}px` },
    { item: last, left: `${lastLeft}px` },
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

/** What a figure's hover says. */
const copyTitle = 'Click or right-click to copy';
/** Copy a row's first figure. */
function copyFirst(event: MouseEvent, row: LandscapeRow) {
  const first = row.series?.[0];
  if (first)
    copyFigure(event, copyHa(first.km2), `${row.label}, ${first.year}, ha`);
}
/** Copy a row's latest figure. */
function copyLatest(event: MouseEvent, row: LandscapeRow) {
  const year = row.series?.[row.series.length - 1].year;
  copyFigure(
    event,
    copyHa(row.km2),
    [row.label, year, 'ha'].filter(Boolean).join(', ')
  );
}
/** Copy one of Intact's shares. */
function copyPill(event: MouseEvent, item: StatYear) {
  copyFigure(
    event,
    formatShare(item.share ?? 0),
    `Intact, ${item.year}, % of the place`
  );
}
/** Copy a kind's figure. */
function copyKind(event: MouseEvent, row: LandscapeRow, kind: StatKind) {
  copyFigure(event, copyHa(kind.km2), `${row.label}, ${kind.label}, ha`);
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
      <div class="landscape-pinned">
        <PlaceStatsChart
          v-if="stats.charts.length || stats.dominant"
          v-model:view="view"
          :charts="stats.charts"
          :dominant="stats.dominant"
          :focus="focus"
          :mark-year="timeline.activeYear"
        />
        <div
          class="landscape-head"
          :style="{ '--line': `${LINE_WIDTH}px` }"
          aria-hidden="true"
        >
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
      </div>

      <ul class="landscape-rows" :style="{ '--line': `${LINE_WIDTH}px` }">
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
              <button
                v-if="pressable(row)"
                type="button"
                class="landscape-press"
                :aria-pressed="row.part === focus"
                :title="`Draw ${row.label} alone in the chart`"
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
              </button>
              <span v-else class="landscape-press">
                <LayerIcon
                  v-if="row.icon"
                  class="landscape-icon"
                  :name="row.icon"
                  :size="15"
                  :style="{ color: row.colour }"
                />
                <Leaf
                  v-else
                  class="landscape-icon"
                  :size="15"
                  :stroke-width="1.9"
                  :color="row.colour"
                  aria-hidden="true"
                />
                {{ row.label }}
              </span>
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
            <button
              v-if="row.series"
              type="button"
              class="landscape-start landscape-figure"
              :title="copyTitle"
              @click="copyFirst($event, row)"
              @contextmenu="copyFirst($event, row)"
            >
              {{ formatStatHaShort(row.series[0].km2) }}
            </button>
            <span v-else />
            <span class="landscape-line">
              <PlaceSparkline
                v-if="row.series"
                :years="row.series"
                :colour="row.colour"
                :note="row.note"
                :axis="axis"
                :label="row.label"
                :width="LINE_WIDTH"
              />
              <template v-if="row.key === 'intact'">
                <button
                  v-for="pill in intactPills"
                  :key="pill.item.year"
                  type="button"
                  class="landscape-pill"
                  :style="{ left: pill.left }"
                  :title="`Intact in ${pill.item.year}. ${copyTitle}`"
                  @click="copyPill($event, pill.item)"
                  @contextmenu="copyPill($event, pill.item)"
                >
                  {{ formatShare(pill.item.share ?? 0) }}%
                </button>
              </template>
            </span>
            <button
              type="button"
              class="landscape-end landscape-figure"
              :title="copyTitle"
              @click="copyLatest($event, row)"
              @contextmenu="copyLatest($event, row)"
            >
              {{ formatStatHaShort(row.km2) }} ha
            </button>
          </div>
          <ul v-if="open.has(row.key)" class="landscape-kinds">
            <li v-for="kind in row.kinds" :key="kind.id" class="landscape-row">
              <span class="landscape-kind-name">{{ kind.label }}</span>
              <span />
              <span />
              <button
                type="button"
                class="landscape-end landscape-figure"
                :title="copyTitle"
                @click="copyKind($event, row, kind)"
                @contextmenu="copyKind($event, row, kind)"
              >
                {{ formatStatHa(kind.km2) }} ha
              </button>
            </li>
          </ul>
        </li>
      </ul>

      <div class="landscape-foot">
        <p class="landscape-hint">Click or right-click a figure to copy it.</p>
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
            <p class="landscape-sources-title">How the figures are counted</p>
            <p v-for="method in methods" :key="method.id">{{ method.text }}</p>
            <p>
              Lines and points, such as roads and wells, count as the ground of
              the map’s 28 m pixels they cross, not as a length or a number of
              sites.
            </p>
            <p v-if="stats.dominant">
              <strong>All</strong>
              gives each pixel its first pressure, in this order: built, mines,
              oil and gas sites, power sites, dams, roads, railways, power
              lines, pipelines, water works, cropland, tree loss since 2001. A
              pixel with none of them, open water included, is Intact.
            </p>
            <p>
              A line runs from its first year to its latest. Tree loss adds up
              from 2001. A hatched year repeats a layer’s nearest data year.
            </p>
            <p class="landscape-method-id">
              Method {{ methods.map(method => method.id).join(', ') }}
            </p>
            <p class="landscape-sources-title is-sources">Sources</p>
            <ul>
              <li v-for="source in sources" :key="source.title">
                <a
                  v-if="source.url"
                  :href="source.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {{ source.title }}
                </a>
                <span v-else class="landscape-source-title">
                  {{ source.title }}
                </span>
                <span class="landscape-source-use">
                  {{ source.layers.join(', ') }}
                  <template v-if="source.note">· {{ source.note }}</template>
                </span>
              </li>
            </ul>
          </PopoverContent>
        </Popover>
      </div>

      <p v-if="copiedMessage" class="landscape-copied" role="status">
        {{ copiedMessage }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.landscape {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.landscape-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted-foreground);
}

/*
 * The toggle, the chart and the column heads stay at the top of the scrolling
 * box, the tab on a wide screen and the profile on a phone, while the rows
 * scroll under them.
 */
.landscape-pinned {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 2px;
  background: var(--background);
  box-shadow: 0 8px 8px -8px rgb(0 0 0 / 18%);
}

/* Fixed columns, so the pinned heads line up with the rows below them. */
.landscape-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 40px var(--line, 96px) 64px;
  column-gap: 6px;
  align-items: center;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.landscape-head {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-bottom: 2px;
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

/* Intact is not a pressure: a heavier rule sets it apart, with room for its pills. */
.landscape-intact {
  border-bottom: 2px solid
    color-mix(in srgb, var(--muted-foreground) 45%, transparent);
}

.landscape-intact > .landscape-row {
  padding-bottom: 18px;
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

.landscape-start {
  text-align: right;
  color: var(--muted-foreground);
  white-space: nowrap;
}

.landscape-line {
  position: relative;
  display: flex;
}

.landscape-end {
  text-align: right;
  white-space: nowrap;
}

.landscape-figure {
  padding: 0 2px;
  margin: 0 -2px;
  border: 0;
  border-radius: 3px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: copy;
}

.landscape-start.landscape-figure {
  color: var(--muted-foreground);
}

.landscape-figure:hover {
  background: var(--on);
}

.landscape-pill {
  position: absolute;
  top: 22px;
  width: 34px;
  box-sizing: border-box;
  padding: 2px 0;
  border: 1px solid color-mix(in srgb, #a3ad8e 55%, white);
  border-radius: 999px;
  background: color-mix(in srgb, #a3ad8e 18%, white);
  color: #4d5540;
  font-size: 9.5px;
  line-height: 1;
  text-align: center;
  white-space: nowrap;
  cursor: copy;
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
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
}

.landscape-hint {
  margin: 0;
  font-size: 11px;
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

<!-- The sources open in a popover outside the tab, so these are not scoped. -->
<style>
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
