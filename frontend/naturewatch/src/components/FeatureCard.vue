<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { Pencil, X } from '@lucide/vue';
import type { OpenFeatureCard } from '@/catalog/useFeatureCard';
import { OSM_LINK_LABEL } from '@/catalog/featureLayers';
import type { DamTarget } from '@/corrections/damEdits';
import useAuthStore from '@/store/AuthStore';

const props = defineProps<{ card: OpenFeatureCard }>();
const emit = defineEmits<{ close: []; edit: [dam: DamTarget] }>();
const auth = useAuthStore();

/** Gap between the card and the clicked point, and the map's edge. */
const GAP = 12;
const element = ref<HTMLElement | null>(null);
const position = ref({ left: 0, top: 0 });

/** Put the card beside the click, inside the map. */
async function place() {
  position.value = { left: props.card.x + GAP, top: props.card.y + GAP };
  await nextTick();
  const box = element.value;
  const frame = box?.offsetParent;
  if (!box || !(frame instanceof HTMLElement)) return;
  const width = box.offsetWidth;
  const height = box.offsetHeight;
  let left = props.card.x + GAP;
  let top = props.card.y + GAP;
  if (left + width > frame.clientWidth - GAP) left = props.card.x - GAP - width;
  if (top + height > frame.clientHeight - GAP)
    top = props.card.y - GAP - height;
  position.value = {
    left: Math.max(GAP, Math.min(left, frame.clientWidth - GAP - width)),
    top: Math.max(GAP, Math.min(top, frame.clientHeight - GAP - height)),
  };
}

watch(() => props.card, place, { immediate: true });
</script>

<template>
  <section
    ref="element"
    class="feature-card map-panel nw"
    role="dialog"
    :aria-label="card.title"
    :style="{ left: `${position.left}px`, top: `${position.top}px` }"
  >
    <header class="feature-card-head">
      <h2 class="feature-card-title">{{ card.title }}</h2>
      <button
        type="button"
        class="feature-card-close"
        aria-label="Close"
        @click="emit('close')"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </header>
    <dl v-if="card.rows.length" class="feature-card-rows">
      <template v-for="row in card.rows" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd>
          <a v-if="row.url" :href="row.url" target="_blank" rel="noopener">
            {{ row.value }}
          </a>
          <template v-else>{{ row.value }}</template>
        </dd>
      </template>
    </dl>
    <p v-if="card.details" class="feature-card-note" role="status">
      {{
        card.details === 'loading'
          ? 'Loading details…'
          : 'Details could not be loaded.'
      }}
    </p>
    <a
      v-if="card.articleUrl"
      class="feature-card-link"
      :href="card.articleUrl"
      target="_blank"
      rel="noopener"
    >
      Wikipedia
    </a>
    <a
      v-if="card.osmUrl"
      class="feature-card-link"
      :href="card.osmUrl"
      target="_blank"
      rel="noopener"
    >
      {{ OSM_LINK_LABEL }}
    </a>
    <button
      v-if="card.dam && auth.isAdmin && auth.editMode"
      type="button"
      class="feature-card-edit map-control"
      @click="emit('edit', card.dam)"
    >
      <Pencil :size="14" aria-hidden="true" />
      Edit
    </button>
  </section>
</template>

<style scoped>
.feature-card {
  --map-panel-padding: 16px;
  position: absolute;
  /* Above the blob buttons, which it can open beside. */
  z-index: 16;
  width: max-content;
  max-width: min(300px, calc(100% - 24px));
  pointer-events: auto;
}

.feature-card-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.feature-card-title {
  flex: 1;
  margin: 0;
  font-family: var(--nw-font-serif);
  font-size: 19px;
  font-weight: 400;
  line-height: 1.15;
  overflow-wrap: anywhere;
}

.feature-card-close {
  display: grid;
  flex: none;
  width: 24px;
  height: 24px;
  place-items: center;
  margin: -2px -4px 0 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--map-control-text);
}

.feature-card-rows {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.3;
}

.feature-card-rows dt {
  color: var(--map-section);
}

.feature-card-rows dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.feature-card-rows a {
  color: inherit;
  text-decoration: underline;
}

.feature-card-note {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.3;
  color: var(--map-section);
}

.feature-card-edit {
  display: flex;
  gap: 6px;
  margin-top: 12px;
}

/* As small as a place's source line. */
.feature-card-link {
  display: inline-block;
  margin: 8px 12px 0 0;
  font-size: 10px;
  line-height: 1.5;
  color: var(--muted-foreground);
}
</style>
