<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import FilterChoiceField from '@/components/FilterChoiceField.vue';
import { loadDesignationChoices, type DesignationChoice } from '@/places/api';

/** Chosen designations, in the order chosen. */
const names = defineModel<string[]>({ required: true });

const props = defineProps<{
  /** Id of the element that names the field. */
  labelledby: string;
  /** Chosen country codes, whose designations are suggested. */
  countries: string[];
}>();

/** Most suggestions listed while no country is chosen. The list scrolls. */
const SUGGESTION_LIMIT = 50;

const search = ref('');
/** Most common first. */
const choices = ref<DesignationChoice[]>([]);
let choicesRequest = 0;

watch(
  () => props.countries.join(','),
  async () => {
    const request = ++choicesRequest;
    const result = await loadDesignationChoices([...props.countries]);
    if (request !== choicesRequest) return;
    choices.value = result.status === 'ok' ? result.designations : [];
  },
  { immediate: true }
);

const suggestions = computed(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle && !props.countries.length) return [];
  const found = choices.value
    .filter(
      choice =>
        !names.value.includes(choice.name) &&
        choice.name.toLowerCase().includes(needle)
    )
    .map(choice => ({
      id: choice.name,
      label: choice.name,
      count: choice.count,
    }));
  return props.countries.length ? found : found.slice(0, SUGGESTION_LIMIT);
});
</script>

<template>
  <FilterChoiceField
    v-model:search="search"
    :labelledby="props.labelledby"
    chosen-label="Designations"
    placeholder="Type a designation"
    empty-text="No designation matches."
    :chosen="names.map(name => ({ id: name, label: name }))"
    :suggestions="suggestions"
    open-on-focus
    @add="name => (names = [...names, name])"
    @remove="name => (names = names.filter(item => item !== name))"
  />
</template>
