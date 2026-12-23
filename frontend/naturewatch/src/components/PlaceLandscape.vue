<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Info } from '@lucide/vue';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import PlaceSparkline from '@/components/PlaceSparkline.vue';
import PlaceStatsChart from '@/components/PlaceStatsChart.vue';
import { timelineRange } from '@/catalog';
import useTimelineStore from '@/store/TimelineStore';
import { STATS_NOT_CALCULATED } from '@/places/display';
import {
  buildPlaceStats,
  INTACT_COLOUR,
  formatShare,
  formatStatHaShort,
  loadPlaceStats,
  statCredits,
  statMethods,
  type PlaceStatRow,
  type StatSprout,
  type StatYear,
} from '@/places/stats';

/** One row of the list: a layer, or a kind under it. */
interface LandscapeRow {
  key: string;
  label: string;
  /** Its part's colour; a kind has none. */
  colour: string | null;
  /** km² by year, for the line, or null for one figure. */
  series: StatYear[] | null;
  km2: number;
  share: number | null;
  note: string | null;
  kind: boolean;
}

const props = defineProps<{
  placeId: string;
  /** The place's area, the share's whole where a layer has no valid area. */
  areaKm2: number | null;
}>();

const timeline = useTimelineStore();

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
const credits = computed(() => statCredits(sprouts.value));
const methods = computed(() => statMethods(rows.value));
/** Tree loss carries its publisher's caveat in the sources. */
const hasTreeLoss = computed(() =>
  rows.value.some(row => row.statId === 'tree_loss_area')
);
/**
 * The rows: Intact first, then the layers in the legend's order, each with
 * its kinds. A row with years shows its first and last; Intact leaves its
 * share to the ring by the place's name.
 */
const list = computed<LandscapeRow[]>(() => {
  const out: LandscapeRow[] = [];
  const intact = stats.value?.dominant?.intact ?? [];
  if (intact.length > 1)
    out.push({
      key: 'intact',
      label: 'Intact',
      colour: INTACT_COLOUR,
      series: intact,
      km2: intact[intact.length - 1].km2,
      share: null,
      note: null,
      kind: false,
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
        series,
        km2: last ? last.km2 : theme.km2,
        share: last ? last.share : theme.share,
        note: theme.seriesNote,
        kind: false,
      });
      for (const kind of theme.kinds)
        out.push({
          key: `${theme.id}-${kind.id}`,
          label: kind.label,
          colour: null,
          series: null,
          km2: kind.km2,
          share: null,
          note: null,
          kind: true,
        });
    }
  return out;
});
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
        :charts="stats.charts"
        :dominant="stats.dominant"
        :mark-year="timeline.activeYear"
      />

      <div class="landscape-list">
        <div class="landscape-row landscape-head" aria-hidden="true">
          <span />
          <span class="landscape-start">First</span>
          <span class="landscape-line" />
          <span class="landscape-end">Latest</span>
          <span class="landscape-share">Share</span>
        </div>
        <dl class="landscape-rows">
          <div
            v-for="row in list"
            :key="row.key"
            class="landscape-row"
            :class="{ 'landscape-kind': row.kind }"
          >
            <dt>
              <span
                v-if="row.colour"
                class="landscape-swatch"
                :style="{ background: row.colour }"
              />
              {{ row.label }}
            </dt>
            <dd>
              <span v-if="row.series" class="landscape-start">
                {{ formatStatHaShort(row.series[0].km2) }}
              </span>
              <PlaceSparkline
                v-if="row.series"
                class="landscape-line"
                :years="row.series"
                :colour="row.colour ?? 'var(--foreground)'"
                :note="row.note"
              />
              <span class="landscape-end">
                {{ formatStatHaShort(row.km2) }} ha
              </span>
              <span v-if="row.share !== null" class="landscape-share">
                {{ formatShare(row.share) }}%
              </span>
            </dd>
          </div>
        </dl>
      </div>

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
          <p class="nw:text-sm nw:font-medium">Sources and method</p>
          <p class="landscape-note landscape-lines">
            Lines and points are counted as the ground of the map’s 28 m pixels
            they cross, not as a length or a number of sites. A share is of the
            place’s area, or of the ground the layer covers for cropland and
            built. All is each pixel’s first pressure, in this order: built,
            mines, oil and gas sites, power sites, dams, roads, railways, power
            lines, pipelines, water works, cropland, tree loss since 2001. A
            pixel with none of them, open water included, is Intact. A line runs
            from 2015, or 2001 for tree loss, to the latest year.
          </p>
          <ul>
            <li v-for="credit in credits" :key="credit.title">
              {{ credit.title }}
              <template v-if="credit.sources.length">
                —
                <template
                  v-for="(source, index) in credit.sources"
                  :key="source.title"
                >
                  {{ index ? ', ' : '' }}
                  <a
                    v-if="source.url"
                    :href="source.url"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {{ source.title }}
                  </a>
                  <template v-else>{{ source.title }}</template>
                </template>
              </template>
            </li>
            <li v-if="hasTreeLoss">
              Tree loss is the loss Hansen et al. map, not an area estimate.
            </li>
            <li v-for="method in methods" :key="method.id">
              Method {{ method.id }}. {{ method.text }}
            </li>
          </ul>
        </PopoverContent>
      </Popover>
    </template>
  </div>
</template>

<style scoped>
.landscape {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.landscape-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted-foreground);
}

.landscape-info {
  align-self: flex-end;
  display: grid;
  flex: none;
  width: 22px;
  height: 22px;
  margin-top: -8px;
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

/*
 * One grid for the whole list: every row takes its columns, so the starts,
 * lines, ends and shares line up and each column fits its widest figure.
 */
.landscape-list {
  display: grid;
  grid-template-columns: minmax(72px, 1fr) auto 64px auto auto;
  column-gap: 8px;
}

.landscape-rows,
.landscape-row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
}

.landscape-rows {
  margin: 0;
}

.landscape-row {
  align-items: center;
  padding: 6px 0;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.landscape-row:not(.landscape-kind) + .landscape-row:not(.landscape-kind) {
  border-top: 1px solid var(--border);
}

.landscape-row dt {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--foreground);
}

.landscape-swatch {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.landscape-row dd {
  display: contents;
}

.landscape-start {
  grid-column: 2;
  text-align: right;
  color: var(--muted-foreground);
  white-space: nowrap;
}

.landscape-line {
  grid-column: 3;
}

.landscape-end {
  grid-column: 4;
  text-align: right;
  color: var(--foreground);
  white-space: nowrap;
}

.landscape-share {
  grid-column: 5;
  text-align: right;
  color: var(--muted-foreground);
  white-space: nowrap;
}

.landscape-head {
  padding: 0 0 2px;
  font-size: 11px;
}

.landscape-head .landscape-end {
  color: var(--muted-foreground);
}

.landscape-rows {
  border-top: 1px solid var(--border);
}

.landscape-kind {
  padding: 1px 0;
  font-size: 12px;
}

.landscape-kind dt {
  padding-left: 14px;
}

.landscape-kind dt,
.landscape-kind .landscape-end {
  color: var(--muted-foreground);
}
</style>

<!-- The sources open in a popover outside the tab, so these are not scoped. -->
<style>
.landscape-sources {
  max-height: min(60vh, 480px);
  overflow-y: auto;
}

.landscape-sources .landscape-lines {
  margin: 0;
  line-height: 1.5;
  color: var(--muted-foreground);
  font-size: 11px;
}

.landscape-sources ul {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted-foreground);
}

.landscape-sources a {
  color: inherit;
  text-decoration: underline;
}
</style>
