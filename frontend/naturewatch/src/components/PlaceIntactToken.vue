<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { INTACT_COLOUR, loadIntactShare } from '@/places/stats';

const props = defineProps<{
  /** Read the place's latest share. The profile passes this. */
  placeId?: string;
  /** A share already read, in percent, as a list card passes it. */
  share?: number | null;
  /** The card's size: a smaller ring with no label under it. */
  small?: boolean;
}>();

const read = ref<{ year: number; share: number } | null>(null);

/** Read the place's latest Intact share. A later place's read wins. */
async function load(id: string | undefined) {
  read.value = null;
  if (!id) return;
  const result = await loadIntactShare(id);
  if (id === props.placeId) read.value = result;
}

watch(() => props.placeId, load, { immediate: true });

/** The share to draw, with its year when it was read here. */
const intact = computed<{ year: number | null; share: number } | null>(() => {
  if (props.placeId) return read.value;
  return props.share == null ? null : { year: null, share: props.share };
});

const SIZE = computed(() => (props.small ? 44 : 52));
const STROKE = computed(() => (props.small ? 4 : 5));
const RADIUS = computed(() => (SIZE.value - STROKE.value) / 2);
const CIRCUMFERENCE = computed(() => 2 * Math.PI * RADIUS.value);

/** Whole percent, with one decimal place below 10 or just short of 100. */
const label = computed(() => {
  const share = intact.value?.share ?? 0;
  // Just short of 100 rounds down, so 99.97 is not shown as 100.
  if (share > 99 && share < 100)
    return (Math.floor(share * 10) / 10).toFixed(1);
  if (share > 0 && share < 10) return share.toFixed(1);
  return String(Math.round(share));
});
const dash = computed(
  () =>
    `${((intact.value?.share ?? 0) / 100) * CIRCUMFERENCE.value} ${CIRCUMFERENCE.value}`
);

/** "Intact in 2025", or "Intact" when the year is not known here. */
const lead = computed(() =>
  intact.value?.year ? `Intact in ${intact.value.year}` : 'Intact'
);
</script>

<template>
  <div
    v-if="intact"
    class="intact-token"
    :class="{ 'is-small': small }"
    role="img"
    :aria-label="`${lead}: ${label}% of the place`"
    :title="`${lead}: ${label}% of the place, with no pressure mapped`"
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
    <!-- The ring is one image, so its texts are not read on their own. -->
    <span v-if="!small" class="intact-token-label">Intact</span>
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

.is-small .intact-token-value {
  top: 22px;
  font-size: 10px;
}

.intact-token-label {
  font-size: 10px;
  color: var(--muted-foreground);
}
</style>
