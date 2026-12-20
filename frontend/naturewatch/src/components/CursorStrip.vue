<script setup lang="ts">
import { computed } from 'vue';
import { formatCoordinates } from '@/components/underCursor';
import type { StripState } from '@/components/useCursor';

const props = defineProps<{ state: StripState }>();

const coordinates = computed(() =>
  formatCoordinates(props.state.lng, props.state.lat)
);
const zoom = computed(() => `z${props.state.zoom.toFixed(1)}`);
</script>

<template>
  <p class="cursor-strip" aria-live="off">
    <span v-if="state.name" class="cursor-strip-name">{{ state.name }}</span>
    <span>{{ coordinates }}</span>
    <span>{{ zoom }}</span>
  </p>
</template>

<style scoped>
.cursor-strip {
  display: flex;
  gap: 8px;
  min-width: 0;
  margin: 0 0 1px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(248, 249, 249, 0.86);
  color: #3a3935;
  font-size: 10px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
}

.cursor-strip-name {
  overflow: hidden;
  max-width: 240px;
  text-overflow: ellipsis;
  font-weight: 600;
}

/* A touch screen has no pointer to follow. */
@media (hover: none) {
  .cursor-strip {
    display: none;
  }
}
</style>
