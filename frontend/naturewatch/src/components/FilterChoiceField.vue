<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { X } from '@lucide/vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from 'reka-ui';

/** A choice a filter field suggests or has chosen. */
interface Choice {
  id: string;
  label: string;
  /** How many places have it, shown beside the name. */
  count?: number;
}

const props = defineProps<{
  /** Id of the element that names the field. */
  labelledby: string;
  /** Names the list of chosen tags. */
  chosenLabel: string;
  placeholder: string;
  /** Shown when nothing matches the typing. */
  emptyText: string;
  /** Chosen, in the order chosen. */
  chosen: Choice[];
  /** What the typing matches, in order. */
  suggestions: Choice[];
  /** Whether the suggestions also show before any typing, while in the field. */
  openOnFocus?: boolean;
}>();

const emit = defineEmits<{ add: [id: string]; remove: [id: string] }>();

const search = defineModel<string>('search', { required: true });

const field = ref<HTMLElement | null>(null);
const focused = ref(false);
let leaving: ReturnType<typeof setTimeout> | undefined;

/** The input has the focus, so the suggestions may show before any typing. */
function enterField() {
  clearTimeout(leaving);
  focused.value = true;
}

/**
 * The input lost the focus. The suggestions close a moment later, so what is
 * under them does not move away from the click that took the focus.
 */
function leaveField() {
  clearTimeout(leaving);
  leaving = setTimeout(() => {
    focused.value = false;
  }, 200);
}

/** Whether the suggestions show, under the field. */
const listOpen = computed(
  () =>
    search.value.trim() !== '' ||
    (props.suggestions.length > 0 && (!props.openOnFocus || focused.value))
);

/**
 * Escape closes the suggestions first. With none open, it closes the dialog.
 * @param event - The key press.
 */
function escapeField(event: KeyboardEvent) {
  if (!listOpen.value) return;
  event.preventDefault();
  event.stopPropagation();
  search.value = '';
  focused.value = false;
}

/** Keep the field and what is under it in view. */
function revealField() {
  void nextTick(() => field.value?.scrollIntoView?.({ block: 'nearest' }));
}

// The suggestions push the dialog's content down. Scroll so they show.
watch(listOpen, open => {
  if (open) revealField();
});

/**
 * Add a suggestion, clear the typing, and keep the new tag in view.
 * @param id - The chosen suggestion.
 */
function add(id: unknown) {
  if (typeof id !== 'string') return;
  if (props.chosen.some(choice => choice.id === id)) return;
  emit('add', id);
  search.value = '';
  revealField();
}
</script>

<template>
  <div ref="field" class="choice-field">
    <ComboboxRoot
      :model-value="null"
      ignore-filter
      :open="listOpen"
      @update:model-value="add"
    >
      <ComboboxAnchor class="choice-anchor">
        <ComboboxInput
          v-model="search"
          :aria-labelledby="props.labelledby"
          class="choice-input"
          :placeholder="props.placeholder"
          @focus="enterField"
          @blur="leaveField"
          @click="enterField"
          @keydown.esc="escapeField"
        />
      </ComboboxAnchor>
      <!-- A press on the list keeps the focus in the input. -->
      <ComboboxContent class="choice-list" position="inline" @mousedown.prevent>
        <ComboboxViewport>
          <ComboboxEmpty class="choice-empty">
            {{ props.emptyText }}
          </ComboboxEmpty>
          <ComboboxItem
            v-for="choice in props.suggestions"
            :key="choice.id"
            :value="choice.id"
            class="choice-item"
          >
            <span>{{ choice.label }}</span>
            <span v-if="choice.count !== undefined" class="choice-item-count">
              {{ choice.count.toLocaleString('en') }}
            </span>
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxRoot>
    <ul
      v-if="props.chosen.length"
      class="choice-chips"
      :aria-label="props.chosenLabel"
    >
      <li v-for="choice in props.chosen" :key="choice.id" class="choice-chip">
        {{ choice.label }}
        <button
          type="button"
          class="choice-remove"
          :aria-label="`Remove ${choice.label}`"
          @click="emit('remove', choice.id)"
        >
          <X :size="12" :stroke-width="2.25" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.choice-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.choice-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.choice-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 4px 2px 8px;
  border-radius: 999px;
  background: var(--accent);
  color: var(--foreground);
  font-size: 12px;
  line-height: 1.4;
}

.choice-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
}

.choice-remove:hover {
  background: var(--muted);
  color: var(--foreground);
}

.choice-remove:focus-visible,
.choice-input:focus-visible {
  outline: 2px solid var(--foreground, #24312c);
  outline-offset: 2px;
}

.choice-input {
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

/* In the page flow under the input, so the dialog grows and scrolls with it. */
.choice-list {
  max-height: 280px;
  margin-top: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
}

.choice-item,
.choice-empty {
  padding: 6px 10px;
  border-radius: 8px;
  color: var(--foreground);
  font-size: 13px;
}

.choice-empty {
  color: var(--muted-foreground);
}

.choice-item {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
}

.choice-item-count {
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.choice-item[data-highlighted] {
  background: var(--muted);
}
</style>
