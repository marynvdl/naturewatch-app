<script setup lang="ts">
import { computed } from 'vue';
import {
  formatShare,
  formatStatHa,
  type DominantChart,
  type DominantSegment,
} from '@/places/stats';

const props = defineProps<{
  dominant: DominantChart;
  /** All: every part. Pressures: the pressures only. */
  scale: 'whole' | 'pressures';
  /** Under Pressures, the one pressure to list, or null for them all. */
  only?: string | null;
}>();

/** The columns: the parts the plot would draw, in the legend's order. */
const parts = computed(() =>
  props.dominant.legend.filter(
    part =>
      props.scale === 'whole' ||
      (part.pressure && (!props.only || part.id === props.only))
  )
);

/** One row a year, newest first. */
const rows = computed(() =>
  props.dominant.years
    .map(item => ({
      year: item.year,
      cells: parts.value.map(
        part =>
          item.segments.find(segment => segment.id === part.id) ??
          (null as DominantSegment | null)
      ),
    }))
    .reverse()
);

const anyCarried = computed(() =>
  rows.value.some(row => row.cells.some(cell => cell?.carriedFrom))
);
</script>

<template>
  <div class="dominant-table">
    <table>
      <caption class="sr-only">
        First pressure by year, in hectares and percent of the place
      </caption>
      <thead>
        <tr>
          <th scope="col">Year</th>
          <th v-for="part in parts" :key="part.id" scope="col">
            {{ part.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.year">
          <th scope="row">{{ row.year }}</th>
          <td v-for="(cell, index) in row.cells" :key="parts[index].id">
            <template v-if="cell">
              {{ formatStatHa(cell.km2) }}
              <span class="dominant-table-share">
                {{ formatShare(cell.share) }}%
              </span>
              <span
                v-if="cell.carriedFrom"
                class="dominant-table-carried"
                :title="`Carried from ${cell.carriedFrom}`"
              >
                *
              </span>
            </template>
            <template v-else>0</template>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="dominant-table-note">
      Hectares and percent of the place.
      <template v-if="anyCarried">* Carried from another year.</template>
    </p>
  </div>
</template>

<style scoped>
.dominant-table {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

th,
td {
  padding: 2px 6px;
  text-align: right;
  border-bottom: 1px solid var(--border);
}

th:first-child {
  position: sticky;
  left: 0;
  padding-left: 0;
  text-align: left;
  background: var(--background);
}

thead th {
  font-weight: 500;
  color: var(--muted-foreground);
}

td {
  color: var(--foreground);
}

.dominant-table-share {
  margin-left: 2px;
  color: var(--muted-foreground);
}

.dominant-table-carried {
  color: var(--muted-foreground);
}

.dominant-table-note {
  margin: 0;
  font-size: 11px;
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
