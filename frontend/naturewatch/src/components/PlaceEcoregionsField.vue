<script lang="ts">
import { loadEcoregionNames, type EcoregionName } from '@/places/api';

/** The ecoregion names, read once per page load and shared by every field. */
let namesRead: Promise<EcoregionName[]> | null = null;
</script>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import FilterChoiceField from '@/components/FilterChoiceField.vue';

/** Chosen ecoregions, in the order chosen. */
const chosen = defineModel<EcoregionName[]>({ required: true });

const props = defineProps<{
  /** Id of the element that names the field. */
  labelledby: string;
}>();

/** Most suggestions listed. The list scrolls. */
const SUGGESTION_LIMIT = 50;

const names = ref<EcoregionName[]>([]);
const search = ref('');

onMounted(async () => {
  namesRead ??= loadEcoregionNames().then(result =>
    result.status === 'ok' ? result.ecoregions : []
  );
  const read = await namesRead;
  // Read again next time when it failed.
  if (!read.length) namesRead = null;
  names.value = read;
});

/**
 * An ecoregion as the field shows it.
 * @param ecoregion - The ecoregion.
 * @returns Its id and name.
 */
function toChoice(ecoregion: EcoregionName) {
  return { id: ecoregion.id, label: ecoregion.name };
}

const suggestions = computed(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle) return [];
  const taken = new Set(chosen.value.map(ecoregion => ecoregion.id));
  return names.value
    .filter(
      ecoregion =>
        !taken.has(ecoregion.id) &&
        ecoregion.name.toLowerCase().includes(needle)
    )
    .sort(
      (a, b) =>
        Number(!a.name.toLowerCase().startsWith(needle)) -
          Number(!b.name.toLowerCase().startsWith(needle)) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, SUGGESTION_LIMIT)
    .map(toChoice);
});

/**
 * Add a suggested ecoregion.
 * @param id - The chosen suggestion's `places.id`.
 */
function add(id: string) {
  const ecoregion = names.value.find(item => item.id === id);
  if (ecoregion) chosen.value = [...chosen.value, ecoregion];
}

/**
 * Remove a chosen ecoregion.
 * @param id - Its `places.id`.
 */
function remove(id: string) {
  chosen.value = chosen.value.filter(item => item.id !== id);
}
</script>

<template>
  <FilterChoiceField
    v-model:search="search"
    :labelledby="props.labelledby"
    chosen-label="Ecoregions"
    placeholder="Type an ecoregion's name"
    empty-text="No ecoregion matches."
    :chosen="chosen.map(toChoice)"
    :suggestions="suggestions"
    @add="add"
    @remove="remove"
  />
</template>
