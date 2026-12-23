<script setup lang="ts">
import { computed } from 'vue';
import LayerIcon from '@/components/LayerIcon.vue';
import { layerCoverage } from '@/catalog';
import type MapLayer from '@/interfaces/MapLayerInterface';
import {
  laneSegments,
  laneSummary,
  markLeft,
  yearOffset,
  yearText,
} from './laneText';

const props = defineProps<{
  /** The layers that are on, in Landscape order. */
  layers: MapLayer[];
  /** The selected year. */
  year: number;
  /** Timeline years, in order. */
  years: number[];
  /** The slider's width in px. Each lane's years are as wide, so they line up with its marks. */
  width: number;
}>();

const emit = defineEmits<{
  /** The hover text of the dot under the pointer, or null when it leaves. */
  dot: [text: string | null];
}>();

const lanes = computed(() =>
  props.layers.map(layer => {
    const coverage = layerCoverage(layer, props.years);
    const since =
      layer.years_since !== undefined && layer.years_since < props.years[0]
        ? layer.years_since
        : undefined;
    return {
      title: layer.title,
      icon: layer.icon,
      color: layer.button_color ?? '#3a3935',
      since,
      summary: laneSummary(layer.title, coverage, since),
      segments: laneSegments(coverage).map(segment => {
        const left = yearOffset(segment.first, props.years, props.width);
        return {
          key: segment.first,
          style: segment.style,
          left: `${left}px`,
          width: `${yearOffset(segment.last, props.years, props.width) - left + 1}px`,
        };
      }),
      dots: coverage
        .filter(entry => entry.kind !== 'none')
        .map(entry => ({
          year: entry.year,
          left: markLeft(entry.year, props.years, props.width),
          data: entry.kind === 'data',
          text: yearText(
            layer.title,
            entry,
            entry.year === props.years[0] ? since : undefined
          ),
        })),
    };
  })
);
</script>

<template>
  <ul class="lanes" aria-label="Years each layer covers">
    <li
      v-for="lane in lanes"
      :key="lane.title"
      class="lane"
      :style="{ '--lane': lane.color }"
    >
      <span class="nw:sr-only">{{ lane.summary }}</span>
      <span class="lane-name" aria-hidden="true">
        <LayerIcon :name="lane.icon" :size="12" />
        <span class="lane-title">{{ lane.title }}</span>
      </span>
      <div
        class="lane-track"
        :style="{ width: `${width}px` }"
        aria-hidden="true"
      >
        <div class="lane-years">
          <span v-if="lane.since !== undefined" class="lane-since" />
          <span
            v-for="segment in lane.segments"
            :key="segment.key"
            class="lane-line"
            :class="`is-${segment.style}`"
            :style="{ left: segment.left, width: segment.width }"
          />
          <span
            v-for="dot in lane.dots"
            :key="dot.year"
            class="lane-dot"
            :class="{ 'is-data': dot.data, 'is-year': dot.year === year }"
            :style="{ left: dot.left }"
            @pointerenter="emit('dot', dot.text)"
            @pointerdown="emit('dot', dot.text)"
            @pointerleave="emit('dot', null)"
          />
        </div>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.lanes {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 8px 0 6px;
  border-bottom: 1px solid var(--border);
  list-style: none;
}

/* Same columns as the timeline row: the name under the year and Play, the years under the slider. */
.lane {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 18px;
}

.lane-name {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 78px;
  flex: none;
  color: var(--lane);
}

.lane-name :deep(svg) {
  flex: none;
}

.lane-title {
  overflow: hidden;
  color: #3a3935;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lane-track {
  position: relative;
  height: 18px;
  flex: none;
}

.lane-years {
  position: absolute;
  inset: 0 8px;
}

/* Lines and dots share one centre row, 8.5px down: the middle of a pixel. */
.lane-line,
.lane-since {
  position: absolute;
  top: 8px;
  height: 1px;
  pointer-events: none;
}

.lane-line.is-solid {
  background: var(--lane);
}

.lane-line.is-dotted {
  background: repeating-linear-gradient(
    90deg,
    var(--lane) 0 1px,
    transparent 1px 3px
  );
}

.lane-since {
  left: -14px;
  width: 14px;
  background: linear-gradient(90deg, transparent, var(--lane));
}

/* A 14px target around a 7px dot. */
.lane-dot {
  position: absolute;
  top: 1.5px;
  width: 14px;
  height: 14px;
  transform: translateX(-50%);
}

.lane-dot::before {
  position: absolute;
  top: 50%;
  left: 50%;
  box-sizing: border-box;
  width: 7px;
  height: 7px;
  border: 1.5px solid var(--lane);
  border-radius: 50%;
  background: #fff;
  content: '';
  transform: translate(-50%, -50%);
}

.lane-dot.is-data::before {
  background: var(--lane);
}

.lane-dot.is-year::before {
  width: 11px;
  height: 11px;
}
</style>
