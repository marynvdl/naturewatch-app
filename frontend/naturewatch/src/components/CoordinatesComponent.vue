<script setup lang="ts">
import { ref, computed, onBeforeUnmount, watch } from 'vue';
import { Copy } from '@lucide/vue';
import { formatCoordinates } from '@/components/underCursor';
import type { CursorListState, CursorRow } from '@/components/useCursor';

const props = defineProps<{ state: CursorListState | null }>();

const emit = defineEmits<{
  close: [];
  outline: [row: CursorRow | null];
  choose: [row: CursorRow];
}>();

const popup = ref<HTMLElement | null>(null);
const coordinates = computed(() =>
  props.state ? formatCoordinates(props.state.lng, props.state.lat) : ''
);

/** Close when a press lands outside the list. */
function onPressOutside(event: PointerEvent) {
  if (popup.value?.contains(event.target as Node)) return;
  emit('close');
}

/** Close on Escape. */
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('close');
}

/** Listen for a dismissing press or key only while the list is open. */
watch(
  () => !!props.state,
  open => {
    if (open) {
      document.addEventListener('pointerdown', onPressOutside, true);
      document.addEventListener('keydown', onKeydown);
    } else {
      document.removeEventListener('pointerdown', onPressOutside, true);
      document.removeEventListener('keydown', onKeydown);
    }
  }
);

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPressOutside, true);
  document.removeEventListener('keydown', onKeydown);
});

/** Copy the coordinates, and close. */
function copyCoordinates() {
  void navigator.clipboard.writeText(coordinates.value);
  emit('close');
}
</script>

<template>
  <div
    v-if="state"
    ref="popup"
    class="cursor-list"
    role="menu"
    :style="{ top: state.y + 'px', left: state.x + 'px' }"
  >
    <button
      type="button"
      role="menuitem"
      class="cursor-row cursor-copy"
      aria-label="Copy coordinates"
      @click="copyCoordinates"
    >
      <Copy :size="14" />
      <span>{{ coordinates }}</span>
    </button>
    <button
      v-for="row in state.rows"
      :key="row.key"
      type="button"
      role="menuitem"
      class="cursor-row"
      @mouseenter="emit('outline', row)"
      @mouseleave="emit('outline', null)"
      @focus="emit('outline', row)"
      @blur="emit('outline', null)"
      @click="emit('choose', row)"
    >
      <span class="cursor-name">{{ row.name ?? '…' }}</span>
      <span v-if="row.type && row.type !== row.name" class="cursor-type">
        {{ row.type }}
      </span>
    </button>
  </div>
</template>

<style scoped>
.cursor-list {
  position: fixed;
  z-index: 20;
  display: flex;
  flex-direction: column;
  min-width: 180px;
  max-width: min(320px, calc(100vw - 16px));
  max-height: 50vh;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #f8f9f9;
  color: #3a3935;
}

.cursor-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 5px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-size: 0.75rem;
  text-align: left;
  cursor: pointer;
}

.cursor-row:hover,
.cursor-row:focus-visible {
  background: #e9ebea;
}

.cursor-copy {
  align-items: center;
}

.cursor-copy + .cursor-row {
  margin-top: 2px;
  border-top: 1px solid var(--border);
  border-radius: 0 0 6px 6px;
}

.cursor-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cursor-type {
  flex-shrink: 0;
  color: #77756e;
  font-size: 0.6875rem;
}
</style>
