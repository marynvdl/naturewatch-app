<script setup lang="ts">
import { computed } from 'vue';
import { formatCoordinates } from '@/components/underCursor';
import type { StripState } from '@/components/useCursor';
import type { StatusSource } from '@/components/statusSources';
import InfoButtonComponent from '@/components/InfoButtonComponent.vue';

/**
 * The always-on strip along the bottom right: the sources of what is on the
 * map, the place under a resting pointer, the coordinates and zoom, and Info.
 */
const props = defineProps<{
  /** The last pointer position, or the map's centre. Null before the map loads. */
  state: StripState | null;
  /** What is drawn on the basemap. Shortened with an ellipsis when long. */
  sources: StatusSource[];
  /** The basemap's credit, always shown in full. */
  credit: StatusSource[];
}>();

const coordinates = computed(() =>
  props.state ? formatCoordinates(props.state.lng, props.state.lat) : ''
);
const zoom = computed(() =>
  props.state ? `z${props.state.zoom.toFixed(1)}` : ''
);
const sourcesTitle = computed(() =>
  props.sources.map(source => source.name).join(' · ')
);
</script>

<template>
  <div class="status-strip">
    <p v-if="sources.length" class="status-sources" :title="sourcesTitle">
      <template v-for="(source, index) in sources" :key="source.name">
        <span v-if="index > 0" aria-hidden="true">·</span>
        <a
          v-if="source.url"
          :href="source.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ source.name }}
        </a>
        <span v-else>{{ source.name }}</span>
      </template>
    </p>
    <p class="status-credit">
      <template v-for="source in credit" :key="source.name">
        <a
          v-if="source.url"
          :href="source.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ source.name }}
        </a>
        <span v-else>{{ source.name }}</span>
      </template>
    </p>
    <p v-if="state" class="status-cursor" aria-live="off">
      <span v-if="state.name" class="status-name">{{ state.name }}</span>
      <span class="status-coordinates">{{ coordinates }}</span>
      <span>{{ zoom }}</span>
    </p>
    <InfoButtonComponent />
  </div>
</template>

<style scoped>
.status-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  height: 16px;
  padding: 0 0 0 8px;
  border-radius: 999px;
  background: rgba(248, 249, 249, 0.86);
  color: #3a3935;
  font-size: 10px;
  line-height: 16px;
}

/* The credits are smaller than the coordinates and zoom. */
.status-sources,
.status-credit {
  font-size: 8.5px;
}

.status-sources {
  overflow: hidden;
  min-width: 0;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.status-credit {
  display: flex;
  flex: none;
  gap: 4px;
  margin: 0;
  white-space: nowrap;
}

.status-strip a {
  color: inherit;
  text-decoration: none;
}

.status-strip a:hover,
.status-strip a:focus-visible {
  text-decoration: underline;
}

.status-cursor {
  display: flex;
  flex: none;
  gap: 8px;
  margin: 0;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* A phone has no pointer, and too little width: the credit, zoom and Info stay. */
@media (max-width: 720px) {
  .status-coordinates {
    display: none;
  }
}

.status-name {
  overflow: hidden;
  max-width: 240px;
  text-overflow: ellipsis;
  font-weight: 600;
}
</style>
