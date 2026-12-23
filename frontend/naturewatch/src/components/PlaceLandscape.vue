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
  THEME_COLOURS,
  formatShare,
  formatStatHa,
  loadPlaceStats,
  statCredits,
  statMethods,
  type PlaceStatRow,
  type StatSprout,
  type StatYear,
} from '@/places/stats';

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
  buildPlaceStats(
    rows.value,
    props.areaKm2,
    timeline.activeYear,
    timelineRange.max
  )
);
const credits = computed(() => statCredits(sprouts.value));
const methods = computed(() => statMethods(rows.value));
/** Tree loss carries its publisher's caveat in the sources. */
const hasTreeLoss = computed(() =>
  rows.value.some(row => row.statId === 'tree_loss_area')
);
/** The map's colour for a theme with a sparkline. */
const colourOf = (themeId: string) =>
  THEME_COLOURS[themeId] ?? 'var(--foreground)';

/** The first and last years of a sparkline, shown before and after it. */
function ends(series: StatYear[] | null) {
  if (!series || series.length < 2) return null;
  return { first: series[0], last: series[series.length - 1] };
}

/** Intact by year, with the timeline's year marked. The token shows its share. */
const intact = computed(() => {
  const years = stats.value?.dominant?.intact ?? [];
  const line = ends(years);
  if (!line) return null;
  const year = Math.min(
    Math.max(timeline.activeYear, line.first.year),
    line.last.year
  );
  return { years, year, ...line };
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

      <dl class="landscape-rows">
        <div v-if="intact" class="landscape-theme">
          <div class="landscape-row">
            <dt>Intact</dt>
            <span class="landscape-start" :title="String(intact.first.year)">
              {{ formatStatHa(intact.first.km2) }}
            </span>
            <PlaceSparkline
              :years="intact.years"
              :mark-year="intact.year"
              :colour="INTACT_COLOUR"
            />
            <dd>
              <span :title="String(intact.last.year)">
                {{ formatStatHa(intact.last.km2) }} ha
              </span>
              <span class="landscape-share" />
            </dd>
          </div>
        </div>
        <template v-for="section in stats.sections" :key="section.id">
          <div
            v-for="theme in section.themes"
            :key="theme.id"
            class="landscape-theme"
          >
            <div class="landscape-row">
              <dt>{{ theme.label }}</dt>
              <template v-if="ends(theme.series)">
                <span
                  class="landscape-start"
                  :title="String(ends(theme.series)?.first.year)"
                >
                  {{ formatStatHa(ends(theme.series)?.first.km2 ?? 0) }}
                </span>
                <PlaceSparkline
                  :years="theme.series ?? []"
                  :mark-year="theme.year"
                  :colour="colourOf(theme.id)"
                  :note="theme.seriesNote"
                />
                <dd>
                  <span :title="String(ends(theme.series)?.last.year)">
                    {{ formatStatHa(ends(theme.series)?.last.km2 ?? 0) }} ha
                  </span>
                  <span class="landscape-share">
                    <template v-if="ends(theme.series)?.last.share != null">
                      {{ formatShare(ends(theme.series)?.last.share ?? 0) }}%
                    </template>
                  </span>
                </dd>
              </template>
              <dd v-else>
                {{ formatStatHa(theme.km2) }} ha
                <span class="landscape-share">
                  <template v-if="theme.share !== null">
                    {{ formatShare(theme.share) }}%
                  </template>
                </span>
              </dd>
            </div>
            <div
              v-for="kind in theme.kinds"
              :key="kind.id"
              class="landscape-row landscape-kind"
            >
              <dt>{{ kind.label }}</dt>
              <dd>{{ formatStatHa(kind.km2) }} ha</dd>
            </div>
          </div>
        </template>
      </dl>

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

.landscape-rows {
  margin: 0;
}

.landscape-theme + .landscape-theme {
  border-top: 1px solid var(--border);
}

.landscape-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  font-size: 13px;
}

.landscape-row dt {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--foreground);
}

.landscape-row dd {
  margin: 0;
  text-align: right;
  color: var(--foreground);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.landscape-share {
  display: inline-block;
  min-width: 48px;
  color: var(--muted-foreground);
}

.landscape-start {
  flex: none;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.landscape-kind {
  padding: 2px 0 2px 12px;
  font-size: 12px;
}

.landscape-kind dt,
.landscape-kind dd {
  color: var(--muted-foreground) !important;
}

.landscape-kind dd {
  padding-right: 48px;
}

.landscape-kind:last-child {
  padding-bottom: 6px;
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
