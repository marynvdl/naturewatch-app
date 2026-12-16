<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import { webUrl } from '@/catalog/featureLayers';
import type { CorrectionStatus } from '@/corrections/api';
import {
  FIELD_LABELS,
  damValueText,
  loadDamEdits,
  reviewDamEdit,
  type StoredDamEdit,
} from '@/corrections/damEdits';
import useDamEditsStore from '@/store/DamEditsStore';

/**
 * The dam edits to review, for an admin in Edit mode, in the Places panel.
 * Choosing one marks the dam on the map and opens its review.
 */
const PAGE = 25;
/** The longest review note `dam_edits` keeps. */
const REVIEW_NOTE_MAX = 500;
const STATUSES: { id: CorrectionStatus; label: string }[] = [
  { id: 'submitted', label: 'Submitted' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const damEdits = useDamEditsStore();
const uid = useId();

const status = ref<CorrectionStatus>('submitted');
const state = ref<'loading' | 'ok' | 'error'>('loading');
const items = ref<StoredDamEdit[]>([]);
const total = ref(0);
const loadingMore = ref(false);
const busy = ref(false);
const error = ref('');
const reviewNote = ref('');
let request = 0;

const chosenId = computed(() => damEdits.chosen?.id ?? null);
const hasMore = computed(() => items.value.length < total.value);
const countText = computed(() => {
  const noun = total.value === 1 ? 'dam edit' : 'dam edits';
  const shown =
    items.value.length === total.value
      ? `${total.value}`
      : `${items.value.length} of ${total.value}`;
  return `${shown} ${status.value} ${noun}`;
});

/**
 * A date as day, short month, and year.
 * @param iso - A timestamp.
 */
function day(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * The site a source link goes to, as the link's text.
 * @param url - The whole address.
 */
function site(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Read the list from the start, keeping as many entries as are shown. */
async function reload() {
  const current = ++request;
  const limit = Math.min(Math.max(PAGE, items.value.length), 200);
  const result = await loadDamEdits([status.value], limit);
  if (current !== request) return;
  if (result.status !== 'ok') {
    state.value = 'error';
    return;
  }
  items.value = result.edits;
  total.value = result.total;
  state.value = 'ok';
}

/** Add the next page. */
async function showMore() {
  if (loadingMore.value) return;
  const current = request;
  loadingMore.value = true;
  const result = await loadDamEdits([status.value], PAGE, items.value.length);
  loadingMore.value = false;
  if (current !== request || result.status !== 'ok') return;
  const have = new Set(items.value.map(item => item.id));
  items.value = [
    ...items.value,
    ...result.edits.filter(item => !have.has(item.id)),
  ];
  total.value = result.total || total.value;
}

/**
 * Switch the status shown. Pressing the chosen one again keeps it.
 * @param next - The status pressed.
 */
function setStatus(next: unknown) {
  if (typeof next !== 'string' || !next || next === status.value) return;
  status.value = next as CorrectionStatus;
  damEdits.chosen = null;
  items.value = [];
  state.value = 'loading';
  void reload();
}

/**
 * Choose an edit, or let go of it when it is chosen.
 * @param item - The edit.
 */
function choose(item: StoredDamEdit) {
  error.value = '';
  reviewNote.value = '';
  damEdits.chosen = chosenId.value === item.id ? null : item;
}

/**
 * Approve or reject the chosen edit, or set it back to submitted.
 * @param next - The new status.
 */
async function review(next: CorrectionStatus) {
  const chosen = damEdits.chosen;
  if (!chosen || busy.value) return;
  busy.value = true;
  error.value = '';
  const failed = await reviewDamEdit(
    chosen.id,
    next,
    next === 'submitted' ? null : reviewNote.value.trim() || null
  );
  if (failed) {
    busy.value = false;
    error.value = failed;
    return;
  }
  damEdits.chosen = null;
  await damEdits.changed();
  busy.value = false;
}

onMounted(reload);
watch(
  () => damEdits.version,
  () => void reload()
);
onBeforeUnmount(() => {
  damEdits.chosen = null;
});
</script>

<template>
  <div class="queue">
    <SegmentedControl
      :model-value="status"
      type="single"
      variant="outline"
      size="sm"
      aria-label="Review status"
      @update:model-value="setStatus"
    >
      <SegmentedControlItem
        v-for="item in STATUSES"
        :key="item.id"
        :value="item.id"
      >
        {{ item.label }}
      </SegmentedControlItem>
    </SegmentedControl>

    <p v-if="state === 'loading'" class="queue-status">Loading dam edits.</p>
    <p v-else-if="state === 'error'" class="queue-status" role="alert">
      The dam edits could not be loaded.
    </p>
    <p v-else-if="total === 0" class="queue-status">
      No dam edit is {{ status }}.
    </p>
    <template v-else>
      <p class="queue-count">{{ countText }}</p>
      <ul class="queue-list" aria-label="Dam edits">
        <li
          v-for="item in items"
          :key="item.id"
          :data-edit-id="item.id"
          class="correction-entry"
          :class="{ 'is-chosen': chosenId === item.id }"
        >
          <button
            type="button"
            class="correction-summary"
            :aria-expanded="chosenId === item.id"
            @click="choose(item)"
          >
            <span class="correction-title">
              {{ item.name ?? 'Unnamed dam' }}
            </span>
            <span class="correction-line">
              {{ FIELD_LABELS[item.field] }}:
              {{ damValueText(item.field, item.oldValue) }} →
              {{ damValueText(item.field, item.value) }}
            </span>
            <span v-if="item.note" class="correction-note">
              {{ item.note }}
            </span>
            <span class="correction-date">
              Submitted {{ day(item.createdAt) }}
              <template v-if="item.reviewedAt">
                · {{ item.status === 'approved' ? 'Approved' : 'Rejected' }}
                {{ day(item.reviewedAt) }}
              </template>
            </span>
          </button>

          <div v-if="chosenId === item.id" class="correction-detail">
            <div v-if="webUrl(item.sourceUrl)" class="correction-field">
              <span class="correction-label">Source</span>
              <a
                class="correction-line"
                :href="item.sourceUrl!"
                target="_blank"
                rel="noopener"
              >
                {{ site(item.sourceUrl!) }}
              </a>
            </div>
            <label
              v-if="item.status === 'submitted'"
              class="correction-field"
              :for="`${uid}-review-note`"
            >
              <span class="correction-label">Review note</span>
              <textarea
                :id="`${uid}-review-note`"
                v-model="reviewNote"
                class="correction-input"
                name="review-note"
                rows="2"
                placeholder="What you checked"
                :maxlength="REVIEW_NOTE_MAX"
              />
            </label>
            <p v-else-if="item.reviewNote" class="correction-line">
              {{ item.reviewNote }}
            </p>
            <p v-if="error" class="correction-error" role="alert">
              {{ error }}
            </p>
            <div class="correction-actions">
              <template v-if="item.status === 'submitted'">
                <button
                  type="button"
                  class="map-control"
                  :disabled="busy"
                  @click="review('approved')"
                >
                  Approve
                </button>
                <button
                  type="button"
                  class="map-control"
                  :disabled="busy"
                  @click="review('rejected')"
                >
                  Reject
                </button>
              </template>
              <button
                v-else
                type="button"
                class="map-control"
                :disabled="busy"
                @click="review('submitted')"
              >
                Back to submitted
              </button>
            </div>
          </div>
        </li>
      </ul>
      <button
        v-if="hasMore"
        type="button"
        class="map-control queue-more"
        :disabled="loadingMore"
        @click="showMore"
      >
        Show more
      </button>
    </template>
  </div>
</template>

<style scoped src="./correctionQueue.css"></style>
