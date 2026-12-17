<script setup lang="ts">
import { computed, ref } from 'vue';
import FilterChoiceField from '@/components/FilterChoiceField.vue';
import { COUNTRY_NAMES } from '@/places/countryNames';
import { countryName } from '@/places/display';

/** Chosen country codes, in the order chosen. */
const codes = defineModel<string[]>({ required: true });

const props = defineProps<{
  /** Id of the element that names the field. */
  labelledby: string;
}>();

/** Most suggestions listed. The list scrolls. */
const SUGGESTION_LIMIT = 50;

const search = ref('');

const suggestions = computed(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle) return [];
  return Object.entries(COUNTRY_NAMES)
    .map(([id, label]) => ({ id, label }))
    .filter(
      ({ id, label }) =>
        !codes.value.includes(id) &&
        (label.toLowerCase().includes(needle) || id.toLowerCase() === needle)
    )
    .sort(
      (a, b) =>
        Number(!a.label.toLowerCase().startsWith(needle)) -
          Number(!b.label.toLowerCase().startsWith(needle)) ||
        a.label.localeCompare(b.label)
    )
    .slice(0, SUGGESTION_LIMIT);
});
</script>

<template>
  <FilterChoiceField
    v-model:search="search"
    :labelledby="props.labelledby"
    chosen-label="Countries"
    placeholder="Type a country's name"
    empty-text="No country matches."
    :chosen="codes.map(id => ({ id, label: countryName(id) }))"
    :suggestions="suggestions"
    @add="id => (codes = [...codes, id])"
    @remove="id => (codes = codes.filter(code => code !== id))"
  />
</template>
