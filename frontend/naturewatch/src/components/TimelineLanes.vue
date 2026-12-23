<script setup lang="ts">
import { computed, ref } from 'vue';
import LayerIcon from '@/components/LayerIcon.vue';
import { layerCoverage } from '@/catalog';
import type MapLayer from '@/interfaces/MapLayerInterface';
import {
  laneRuns,
  laneSummary,
  runExtent,
  runText,
  yearPercent,
  yearText,
} from './laneText';

const props = defineProps<{
  /** The layers that are on, in Landscape order. */
  layers: MapLayer[];
  /** The selected year. */
  year: number;
  /** Timeline years, in order. */
  years: number[];
}>();

/** The hover text, on one lane at a time. */
const tip = ref<{ lane: string; left: number; text: string } | null>(null);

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
      sinceText: `${layer.title} · data since ${since}`,
      summary: laneSummary(layer.title, coverage, since),
      runs: laneRuns(coverage)
        .filter(run => run.kind !== 'none')
        .map(run => ({
          ...runExtent(run, props.years),
          key: run.first,
          kind: run.kind,
          text: runText(layer.title, run),
        })),
      dots: coverage
        .filter(entry => entry.kind !== 'none')
        .map(entry => ({
          year: entry.year,
          left: yearPercent(entry.year, props.years),
          data: entry.kind === 'data',
          text: yearText(layer.title, entry),
        })),
    };
  })
);

/** Show hover text on a lane. A tap does the same on a touch screen. */
function show(lane: string, left: number, text: string) {
  tip.value = { lane, left, text };
}

/**
 *
 */
function hide() {
  tip.value = null;
}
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
      <span class="lane-name" aria-hidden="true" :title="lane.title">
        <LayerIcon :name="lane.icon" :size="12" />
        <span class="lane-title">{{ lane.title }}</span>
      </span>
      <div class="lane-track" aria-hidden="true" @pointerleave="hide">
        <div class="lane-years">
          <span
            v-if="lane.since !== undefined"
            class="lane-since"
            @pointerenter="show(lane.title, 0, lane.sinceText)"
            @pointerdown="show(lane.title, 0, lane.sinceText)"
          />
          <span
            v-for="run in lane.runs"
            :key="run.key"
            class="lane-run"
            :class="`is-${run.kind}`"
            :style="{ left: `${run.left}%`, width: `${run.width}%` }"
            @pointerenter="show(lane.title, run.middle, run.text)"
            @pointerdown="show(lane.title, run.middle, run.text)"
          />
          <span
            v-for="dot in lane.dots"
            :key="dot.year"
            class="lane-dot"
            :class="{ 'is-data': dot.data, 'is-year': dot.year === year }"
            :style="{ left: `${dot.left}%` }"
            @pointerenter="show(lane.title, dot.left, dot.text)"
            @pointerdown="show(lane.title, dot.left, dot.text)"
          />
          <span
            v-if="tip && tip.lane === lane.title"
            class="lane-tip"
            :style="{ left: `${tip.left}%` }"
          >
            {{ tip.text }}
          </span>
        </div>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.lanes {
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
  width: calc(2.6rem + 36px);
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
  width: 300px;
  height: 18px;
  flex: none;
}

.lane-years {
  position: absolute;
  inset: 0 8px;
}

.lane-run,
.lane-since {
  position: absolute;
  top: 0;
  bottom: 0;
}

.lane-run::before,
.lane-since::before {
  position: absolute;
  top: 8.5px;
  right: 0;
  left: 0;
  height: 1px;
  content: '';
}

.lane-run.is-data::before {
  background: var(--lane);
}

.lane-run.is-carried::before {
  background: repeating-linear-gradient(
    90deg,
    var(--lane) 0 4px,
    transparent 4px 7px
  );
}

.lane-since {
  left: -14px;
  width: 14px;
}

.lane-since::before {
  background: linear-gradient(90deg, transparent, var(--lane));
}

/* A 14px target around a 7px dot. */
.lane-dot {
  position: absolute;
  top: 2px;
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
  width: 10px;
  height: 10px;
}

.lane-tip {
  position: absolute;
  bottom: calc(100% + 2px);
  z-index: 5;
  padding: 4px 8px;
  border-radius: 6px;
  background: #1f1f1d;
  color: #fff;
  font-size: 12px;
  line-height: 1.3;
  pointer-events: none;
  transform: translateX(-50%);
  white-space: nowrap;
}
</style>
