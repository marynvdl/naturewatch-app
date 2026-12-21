<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  watch,
} from 'vue';
import CorrectionPhotosField from '@/components/CorrectionPhotosField.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import { catalog } from '@/catalog';
import {
  CORRECTION_PHOTO_MAX,
  editCorrectionShape,
  loadCorrections,
  photoUrls,
  removeCorrectionPhotoObjects,
  reviewCorrection,
  setCorrectionPhotos,
  uploadCorrectionPhoto,
  type CorrectionStatus,
  type StoredCorrection,
} from '@/corrections/api';
import { ACTION_LABELS, valueText, yearsText } from '@/corrections/form';
import useCorrectionsStore from '@/store/CorrectionsStore';

/**
 * The corrections to review, for an admin in Edit mode, in the Places panel.
 * Choosing one outlines it on the map and opens its photos and review.
 */
const PAGE = 25;
/** The longest review note `layer_corrections` keeps. */
const REVIEW_NOTE_MAX = 500;
const STATUSES: { id: CorrectionStatus; label: string }[] = [
  { id: 'submitted', label: 'Submitted' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
];

const corrections = useCorrectionsStore();
const uid = useId();

const status = ref<CorrectionStatus>('submitted');
const state = ref<'loading' | 'ok' | 'error'>('loading');
const items = ref<StoredCorrection[]>([]);
const total = ref(0);
const loadingMore = ref(false);
const busy = ref(false);
const error = ref('');
const reviewNote = ref('');
const urls = ref<Record<string, string>>({});
let request = 0;

const chosenId = computed(() => corrections.chosen?.id ?? null);
const hasMore = computed(() => items.value.length < total.value);
const countText = computed(() => {
  const noun = total.value === 1 ? 'correction' : 'corrections';
  const shown =
    items.value.length === total.value
      ? `${total.value}`
      : `${items.value.length} of ${total.value}`;
  return `${shown} ${status.value} ${noun}`;
});
const chosenPhotos = computed(() =>
  (corrections.chosen?.photoPaths ?? []).map(path => ({
    key: path,
    src: urls.value[path] ?? '',
  }))
);

/**
 * The layer's title in the catalog, or its id when it has left the catalog.
 * @param id - The layer id.
 */
function layerTitle(id: string): string {
  return catalog.layers.find(layer => layer.id === id)?.title ?? id;
}

/**
 * What the correction says should be there.
 * @param item - The correction.
 */
function actionText(item: StoredCorrection): string {
  const block = catalog.layers.find(
    layer => layer.id === item.layerId
  )?.corrections;
  return [
    ACTION_LABELS[item.action],
    valueText(block, item.value),
    item.groundInstead ? `Instead: ${item.groundInstead}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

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

/** Read the list from the start, keeping as many entries as are shown. */
async function reload() {
  const current = ++request;
  const limit = Math.min(Math.max(PAGE, items.value.length), 200);
  const result = await loadCorrections([status.value], limit, 0);
  if (current !== request) return;
  if (result.status !== 'ok') {
    state.value = 'error';
    return;
  }
  items.value = result.corrections;
  total.value = result.total;
  state.value = 'ok';
  const fresh = items.value.find(item => item.id === chosenId.value);
  if (fresh) corrections.chosen = fresh;
  else if (corrections.chosen?.status === status.value) {
    // Chosen on the map, but further down the list than is read.
    items.value = [corrections.chosen, ...items.value];
  }
}

/**
 * Show a correction chosen on the map: switch to its status, and scroll to it.
 * @param id - The chosen correction.
 */
async function follow(id: string | null) {
  const chosen = corrections.chosen;
  if (!id || !chosen) return;
  if (chosen.status !== status.value) {
    status.value = chosen.status;
    items.value = [];
    state.value = 'loading';
    await reload();
  } else if (!items.value.some(item => item.id === id)) {
    items.value = [chosen, ...items.value];
  }
  await nextTick();
  document
    .querySelector(`[data-correction-id="${id}"]`)
    ?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
}

/** Add the next page. */
async function showMore() {
  if (loadingMore.value) return;
  const current = request;
  loadingMore.value = true;
  const result = await loadCorrections(
    [status.value],
    PAGE,
    items.value.length
  );
  loadingMore.value = false;
  if (current !== request || result.status !== 'ok') return;
  const have = new Set(items.value.map(item => item.id));
  items.value = [
    ...items.value,
    ...result.corrections.filter(item => !have.has(item.id)),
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
  corrections.chosen = null;
  items.value = [];
  state.value = 'loading';
  void reload();
}

/**
 * Choose a correction, or let go of it when it is chosen.
 * @param item - The correction.
 */
function choose(item: StoredCorrection) {
  error.value = '';
  corrections.chosen = chosenId.value === item.id ? null : item;
}

/** Sign links for the chosen correction's photos. */
watch(
  () => corrections.chosen?.photoPaths.join('\n') ?? '',
  async () => {
    const chosen = corrections.chosen;
    const missing = (chosen?.photoPaths ?? []).filter(
      path => !urls.value[path]
    );
    if (missing.length === 0) return;
    urls.value = { ...urls.value, ...(await photoUrls(missing)) };
  },
  { immediate: true }
);

/** The review note follows the chosen correction, and the list follows the map. */
watch(chosenId, id => {
  reviewNote.value = corrections.chosen?.reviewNote ?? '';
  void follow(id);
});

/** Whether Edit shape is open on the chosen correction. */
const editingShape = computed(() => corrections.shapeEdit !== null);

/** Open the chosen correction's shape in the map's draw tool. */
function editShape() {
  const chosen = corrections.chosen;
  if (!chosen || busy.value) return;
  error.value = '';
  corrections.shapeEdit = chosen.geometry;
}

/** Close Edit shape, leaving the shape as it was. */
function cancelShape() {
  corrections.shapeEdit = null;
}

/** Store the edited shape. The correction goes back to submitted. */
async function saveShape() {
  const chosen = corrections.chosen;
  const shape = corrections.shapeEdited;
  if (!chosen || !shape || busy.value) return;
  busy.value = true;
  error.value = '';
  const failed = await editCorrectionShape(chosen.id, shape);
  busy.value = false;
  if (failed) {
    error.value = failed;
    return;
  }
  corrections.shapeEdit = null;
  corrections.chosen = {
    ...chosen,
    geometry: shape,
    status: 'submitted',
    reviewNote: null,
    reviewedAt: null,
  };
  void follow(chosen.id);
  corrections.changed();
}

/**
 * Approve or reject the chosen correction, or set it back to submitted.
 * @param next - The new status.
 */
async function review(next: CorrectionStatus) {
  const chosen = corrections.chosen;
  if (!chosen || busy.value) return;
  busy.value = true;
  error.value = '';
  const failed = await reviewCorrection(
    chosen.id,
    next,
    next === 'submitted' ? null : reviewNote.value.trim() || null
  );
  busy.value = false;
  if (failed) {
    error.value = failed;
    return;
  }
  corrections.chosen = null;
  corrections.changed();
}

/**
 * Upload photos to the chosen correction.
 * @param files - The chosen files.
 */
async function addPhotos(files: File[]) {
  const chosen = corrections.chosen;
  if (!chosen || busy.value) return;
  busy.value = true;
  error.value = '';
  const room = CORRECTION_PHOTO_MAX - chosen.photoPaths.length;
  const results = await Promise.all(
    files.slice(0, room).map(file => uploadCorrectionPhoto(chosen.id, file))
  );
  const added = results.flatMap(result =>
    'path' in result ? [result.path] : []
  );
  const problem = results.find(result => 'error' in result);
  const paths = [...new Set([...chosen.photoPaths, ...added])];
  const failed =
    added.length > 0 ? await setCorrectionPhotos(chosen.id, paths) : null;
  busy.value = false;
  if (failed || problem) {
    error.value =
      failed ?? (problem && 'error' in problem ? problem.error : '');
  }
  if (!failed && added.length > 0) corrections.changed();
}

/**
 * Remove a photo from the chosen correction, and its stored object.
 * @param path - Its object path.
 */
async function removePhoto(path: string) {
  const chosen = corrections.chosen;
  if (!chosen || busy.value) return;
  busy.value = true;
  error.value = '';
  const failed = await setCorrectionPhotos(
    chosen.id,
    chosen.photoPaths.filter(item => item !== path)
  );
  busy.value = false;
  if (failed) {
    error.value = failed;
    return;
  }
  await removeCorrectionPhotoObjects([path]);
  corrections.changed();
}

onMounted(reload);
watch(
  () => corrections.version,
  () => void reload()
);
onBeforeUnmount(() => {
  corrections.shapeEdit = null;
  corrections.chosen = null;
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

    <p v-if="state === 'loading'" class="queue-status">Loading corrections.</p>
    <p v-else-if="state === 'error'" class="queue-status" role="alert">
      The corrections could not be loaded.
    </p>
    <p v-else-if="total === 0" class="queue-status">
      No correction is {{ status }}.
    </p>
    <template v-else>
      <p class="queue-count">{{ countText }}</p>
      <ul class="queue-list" aria-label="Corrections">
        <li
          v-for="item in items"
          :key="item.id"
          :data-correction-id="item.id"
          class="correction-entry"
          :class="{ 'is-chosen': chosenId === item.id }"
        >
          <button
            type="button"
            class="correction-summary"
            :aria-expanded="chosenId === item.id"
            @click="choose(item)"
          >
            <span class="correction-title">{{ layerTitle(item.layerId) }}</span>
            <span class="correction-line">{{ actionText(item) }}</span>
            <span class="correction-line">{{ yearsText(item.years) }}</span>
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
            <div class="correction-field">
              <span class="correction-label">Photos</span>
              <CorrectionPhotosField
                :photos="chosenPhotos"
                :busy="busy"
                @add="addPhotos"
                @remove="removePhoto"
              />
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
            <div v-if="editingShape" class="correction-actions">
              <p class="correction-line">
                Drag the corners on the map. A saved shape goes back to
                Submitted.
              </p>
              <button
                type="button"
                class="map-control"
                :disabled="busy"
                @click="saveShape"
              >
                Save shape
              </button>
              <button
                type="button"
                class="map-control"
                :disabled="busy"
                @click="cancelShape"
              >
                Cancel
              </button>
            </div>
            <div v-else class="correction-actions">
              <button
                type="button"
                class="map-control"
                :disabled="busy"
                @click="editShape"
              >
                Edit shape
              </button>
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
