<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { INTACT_COLOUR, loadIntactShare } from '@/places/stats';

const props = defineProps<{ placeId: string }>();

const intact = ref<{ year: number; share: number } | null>(null);

/** Read the place's latest Intact share. A later place's read wins. */
async function load(id: string) {
  intact.value = null;
  const result = await loadIntactShare(id);
  if (id === props.placeId) intact.value = result;
}

watch(() => props.placeId, load, { immediate: true });

const SIZE = 52;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Whole percent, with one decimal place below 10 or just short of 100. */
const label = computed(() => {
  const share = intact.value?.share ?? 0;
  if ((share > 0 && share < 10) || (share > 99 && share < 100))
    return share.toFixed(1);
  return String(Math.round(share));
});
const dash = computed(
  () => `${((intact.value?.share ?? 0) / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`
);
</script>

<template>
  <div
    v-if="intact"
    class="intact-token"
    role="img"
    :aria-label="`Intact in ${intact.year}: ${label}% of the place`"
    :title="`Intact in ${intact.year}: ${label}% of the place, with no pressure mapped`"
  >
    <svg
      :width="SIZE"
      :height="SIZE"
      :viewBox="`0 0 ${SIZE} ${SIZE}`"
      aria-hidden="true"
    >
      <circle
        :cx="SIZE / 2"
        :cy="SIZE / 2"
        :r="RADIUS"
        fill="none"
        stroke="var(--border)"
        :stroke-width="STROKE"
      />
      <circle
        :cx="SIZE / 2"
        :cy="SIZE / 2"
        :r="RADIUS"
        fill="none"
        :stroke="INTACT_COLOUR"
        :stroke-width="STROKE"
        :stroke-dasharray="dash"
        stroke-linecap="butt"
        :transform="`rotate(-90 ${SIZE / 2} ${SIZE / 2})`"
      />
    </svg>
    <span class="intact-token-value" aria-hidden="true">{{ label }}%</span>
    <span class="intact-token-label" aria-hidden="true">Intact</span>
  </div>
</template>

<style scoped>
.intact-token {
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.intact-token-value {
  position: absolute;
  top: 26px;
  left: 50%;
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--foreground);
  transform: translate(-50%, -50%);
}

.intact-token-label {
  font-size: 10px;
  color: var(--muted-foreground);
}
</style>
