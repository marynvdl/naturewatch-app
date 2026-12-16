<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';
import EditDialog from '@/components/EditDialog.vue';
import { Button } from '@/components/ui/button';
import { webUrl } from '@/catalog/featureLayers';
import { CORRECTION_NOTE_MAX } from '@/corrections/form';
import {
  FIELD_LABELS,
  FIRST_DAM_YEAR,
  LAST_DAM_YEAR,
  barrierOptions,
  submitDamEdit,
  type DamField,
} from '@/corrections/damEdits';
import useDamEditsStore from '@/store/DamEditsStore';

/** The form for one dam's year and barrier, opened from its card. */
const damEdits = useDamEditsStore();
const uid = useId();
const options = barrierOptions();

/** What the dam has now. A field that saved moves on, so a second try sends only the rest. */
const stored = ref<Record<DamField, string>>({ since: '', barrier: '' });
const year = ref('');
const barrier = ref('');
const sourceUrl = ref('');
const note = ref('');
const busy = ref(false);
const error = ref('');

const open = computed({
  get: () => damEdits.editing !== null,
  set: value => {
    if (!value && !busy.value) damEdits.editing = null;
  },
});

watch(
  () => damEdits.editing,
  dam => {
    if (!dam) return;
    stored.value = {
      since: dam.since ? String(dam.since) : '',
      barrier: dam.barrier,
    };
    year.value = stored.value.since;
    barrier.value = dam.barrier;
    sourceUrl.value = '';
    note.value = '';
    error.value = '';
  },
  { immediate: true }
);

const yearChanged = computed(() => year.value !== stored.value.since);
const barrierChanged = computed(() => barrier.value !== stored.value.barrier);
const link = computed(() => webUrl(sourceUrl.value));

/** What still keeps the form from saving, or empty. */
const problem = computed(() => {
  if (!yearChanged.value && !barrierChanged.value) {
    return 'Change the year or the barrier.';
  }
  if (yearChanged.value) {
    const number = Number(year.value);
    if (!year.value) return 'A year cannot be removed. Enter another year.';
    if (
      !Number.isInteger(number) ||
      number < FIRST_DAM_YEAR ||
      number > LAST_DAM_YEAR
    ) {
      return `Enter a year from ${FIRST_DAM_YEAR} to ${LAST_DAM_YEAR}.`;
    }
  }
  if (sourceUrl.value.trim() && !link.value) {
    return 'The source link must be a whole web address.';
  }
  if (yearChanged.value && !link.value) return 'A year needs a source link.';
  if (!link.value && !note.value.trim()) {
    return 'A barrier needs a source link or a note.';
  }
  return '';
});

/**
 * Read the year field. A number input can give a number or text.
 * @param event - The input event.
 */
function setYear(event: Event) {
  year.value = (event.target as HTMLInputElement).value.trim();
}

/**
 * Save each changed field as one edit.
 * @param approve - Whether to approve them at once.
 */
async function save(approve: boolean) {
  const dam = damEdits.editing;
  if (!dam || problem.value || busy.value) return;
  busy.value = true;
  error.value = '';
  const changes: [DamField, string][] = [];
  if (yearChanged.value) changes.push(['since', String(Number(year.value))]);
  if (barrierChanged.value) changes.push(['barrier', barrier.value]);
  let saved = false;
  for (const [field, value] of changes) {
    const failed = await submitDamEdit({
      dam,
      field,
      value,
      sourceUrl: link.value,
      note: note.value.trim() || null,
      approve,
    }).catch(() => 'The edit could not be saved.');
    if (failed) {
      error.value = `${FIELD_LABELS[field]}: ${failed}`;
      break;
    }
    saved = true;
    stored.value[field] = field === 'since' ? year.value : value;
  }
  if (saved) await damEdits.changed();
  busy.value = false;
  if (!error.value) damEdits.editing = null;
}
</script>

<template>
  <EditDialog
    v-model:open="open"
    :title="damEdits.editing?.name ?? 'Unnamed dam'"
    description="Set the year the dam was built or how it blocks the river, with the source."
    submit-label="Save and approve"
    :submit-disabled="!!problem"
    :busy="busy"
    :error="error"
    @submit="save(true)"
  >
    <label class="correction-field" :for="`${uid}-year`">
      <span class="correction-label">{{ FIELD_LABELS.since }}</span>
      <input
        :id="`${uid}-year`"
        class="correction-input"
        type="number"
        name="since"
        step="1"
        :min="FIRST_DAM_YEAR"
        :max="LAST_DAM_YEAR"
        placeholder="Not dated"
        :value="year"
        @input="setYear"
      />
    </label>
    <label class="correction-field" :for="`${uid}-barrier`">
      <span class="correction-label">{{ FIELD_LABELS.barrier }}</span>
      <select
        :id="`${uid}-barrier`"
        v-model="barrier"
        class="correction-input"
        name="barrier"
      >
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
    </label>
    <label class="correction-field" :for="`${uid}-source`">
      <span class="correction-label">Source link</span>
      <input
        :id="`${uid}-source`"
        v-model="sourceUrl"
        class="correction-input"
        type="text"
        inputmode="url"
        name="source-url"
        placeholder="https://"
        maxlength="2000"
      />
    </label>
    <label class="correction-field" :for="`${uid}-note`">
      <span class="correction-label">Note</span>
      <textarea
        :id="`${uid}-note`"
        v-model="note"
        class="correction-input"
        name="note"
        rows="3"
        placeholder="What you checked"
        :maxlength="CORRECTION_NOTE_MAX"
      />
    </label>
    <p v-if="problem" class="queue-status">{{ problem }}</p>
    <template #actions>
      <Button
        type="button"
        variant="outline"
        :disabled="!!problem || busy"
        @click="save(false)"
      >
        Submit for review
      </Button>
    </template>
  </EditDialog>
</template>

<style scoped src="./correctionQueue.css"></style>
