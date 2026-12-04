<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from 'reka-ui';

const props = defineProps<{
  /** Suggestions, most used first. */
  options: string[];
  id?: string;
  invalid?: boolean;
  /** List the first suggestions as soon as the field has focus, before typing. */
  showAll?: boolean;
  name?: string;
  placeholder?: string;
  maxlength?: number;
}>();

/** Whether the field has focus. Kept briefly after blur, so a click on a suggestion lands. */
const focused = ref(false);
let blurWait: ReturnType<typeof setTimeout> | null = null;

/** The field gained focus. */
function onFocus() {
  if (blurWait) clearTimeout(blurWait);
  focused.value = true;
}

/** The field lost focus. Wait, so a click on a suggestion still lands. */
function onBlur() {
  blurWait = setTimeout(() => (focused.value = false), 150);
}

/** The typed text. Any text is allowed, not only a suggestion. */
const text = defineModel<string>({ required: true });

/** Suggestions shown at once. */
const SUGGESTION_LIMIT = 8;

const suggestions = computed(() => {
  const needle = text.value.trim().toLowerCase();
  if (!needle)
    return props.showAll && focused.value
      ? props.options.slice(0, SUGGESTION_LIMIT)
      : [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const option of props.options) {
    const lower = option.toLowerCase();
    if (lower === needle) continue;
    if (lower.startsWith(needle)) starts.push(option);
    else if (lower.includes(needle)) contains.push(option);
    if (starts.length >= SUGGESTION_LIMIT) break;
  }
  return [...starts, ...contains].slice(0, SUGGESTION_LIMIT);
});

/**
 * Put the chosen suggestion in the field.
 * @param value - The chosen option.
 */
function choose(value: unknown) {
  if (typeof value === 'string') text.value = value;
}
</script>

<template>
  <!-- The text is the value, so Reka must never reset it to its own empty selection. -->
  <ComboboxRoot
    :model-value="null"
    ignore-filter
    :reset-search-term-on-select="false"
    :reset-search-term-on-blur="false"
    :open="suggestions.length > 0"
    @update:model-value="choose"
  >
    <ComboboxAnchor>
      <ComboboxInput
        :id="id"
        v-model="text"
        class="suggest-input"
        :name="name"
        :placeholder="placeholder"
        :maxlength="maxlength"
        :aria-invalid="invalid || undefined"
        @focus="onFocus"
        @blur="onBlur"
      />
    </ComboboxAnchor>
    <!-- Pressing a suggestion keeps focus in the field, so the list stays open until the click lands. -->
    <ComboboxContent
      class="suggest-list nw"
      position="popper"
      :side-offset="4"
      @mousedown.prevent
    >
      <ComboboxViewport>
        <ComboboxItem
          v-for="option in suggestions"
          :key="option"
          :value="option"
          class="suggest-item"
        >
          {{ option }}
        </ComboboxItem>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxRoot>
</template>

<style scoped>
.suggest-input {
  width: 100%;
  height: 36px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font: inherit;
  font-size: 14px;
}

.suggest-input:focus-visible {
  outline: 2px solid var(--foreground, #24312c);
  outline-offset: 2px;
}
</style>

<style>
/* Rendered outside the component, so not scoped. */
.suggest-list {
  /* Above an edit dialog, which can hold the field. */
  z-index: 1302;
  width: var(--reka-combobox-trigger-width);
  max-height: 240px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
  box-shadow: 0 8px 24px rgb(0 0 0 / 12%);
}

.suggest-item {
  padding: 6px 10px;
  border-radius: 8px;
  color: var(--foreground);
  font-size: 13px;
  cursor: pointer;
}

.suggest-item[data-highlighted] {
  background: var(--muted);
}
</style>
