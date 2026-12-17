<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue';
import EditDialog from '@/components/EditDialog.vue';
import PlaceBoundaryReview from '@/components/PlaceBoundaryReview.vue';
import PlaceSuggestInput from '@/components/PlaceSuggestInput.vue';
import { Button } from '@/components/ui/button';
import {
  ATTENTION_PRESETS,
  STATUS_NOTE_MAX,
  STATUS_REASON_MAX,
  WITHDRAWAL_PRESETS,
  loadPlaceStatus,
  loadStatusReasons,
  setAreaRole,
  setPlaceAttention,
  setPlaceWithdrawn,
  type PlaceStatus,
} from '@/places/status';
import usePlacesStore from '@/store/PlacesStore';

/**
 * The Status tab, in Edit mode: whether the place is counted in Stats, a
 * verdict on its current boundary, and for the place itself, hide it from the
 * map or show it again, and flag it for follow-up or clear the flag. Hiding
 * and flagging open a form for a reason and an optional note.
 */
const props = defineProps<{
  placeId: string;
  /** The place's status, as the profile read it. */
  placeStatus: PlaceStatus;
}>();

const emit = defineEmits<{
  /** The place was withdrawn, restored, flagged, or cleared. */
  changed: [placeStatus: PlaceStatus];
}>();

/** Which form a change came from. */
type Kind = 'withdrawal' | 'attention';

const placesStore = usePlacesStore();
/** Ties each label to its control. */
const uid = useId();

/** The form that is open, if any. */
const form = ref<Kind | null>(null);
const reason = ref('');
const note = ref('');
const busy = ref(false);
/** Why the last save from the form failed. */
const formError = ref('');
/** Why the last Show on map or Clear flag failed. */
const error = ref('');

/** Reasons to suggest: those in use, most used first, then the presets. */
const reasons = ref<Record<Kind, string[]>>({
  withdrawal: [...WITHDRAWAL_PRESETS],
  attention: [...ATTENTION_PRESETS],
});

/** Read the reasons in use, for both forms. */
async function loadReasons() {
  const [withdrawal, attention] = await Promise.all([
    loadStatusReasons('withdrawal'),
    loadStatusReasons('attention'),
  ]);
  reasons.value = { withdrawal, attention };
}

onMounted(loadReasons);

const FORM_TITLE: Record<Kind, string> = {
  withdrawal: 'Hide from map',
  attention: 'Flag for follow-up',
};

const FORM_DESCRIPTION: Record<Kind, string> = {
  withdrawal:
    'A hidden place leaves the map, the list, and search for everyone, and Stats does not count it.',
  attention: 'A flagged place is listed under Follow-up.',
};

/** Whether the open form saves a change to a place already hidden or flagged. */
const editingStored = computed(() =>
  form.value === 'withdrawal'
    ? props.placeStatus.withdrawn
    : !!props.placeStatus.attentionReason
);

const formOpen = computed({
  get: () => form.value !== null,
  set: open => {
    if (!open && !busy.value) form.value = null;
  },
});

/**
 * Open a form, filled with what is stored.
 * @param kind - Hide from map, or Flag for follow-up.
 */
function openForm(kind: Kind) {
  const current = props.placeStatus;
  reason.value =
    (kind === 'withdrawal'
      ? current.withdrawalReason
      : current.attentionReason) ?? '';
  note.value =
    (kind === 'withdrawal' ? current.withdrawalNote : current.attentionNote) ??
    '';
  formError.value = '';
  error.value = '';
  form.value = kind;
}

/**
 * Run one change, then read the place's status again.
 * @param kind - Which status changes, or the area's role.
 * @param save - The change. Resolves to an error message, or null.
 * @returns An error message, or null.
 */
async function run(
  kind: Kind | 'role',
  save: () => Promise<string | null>
): Promise<string | null> {
  busy.value = true;
  const id = props.placeId;
  const message = await save();
  if (message) {
    busy.value = false;
    return message;
  }
  const read = await loadPlaceStatus(id);
  busy.value = false;
  if (kind === 'withdrawal') void placesStore.loadWithdrawn();
  if (kind !== 'attention') void placesStore.loadDesignations();
  placesStore.adminListVersion += 1;
  void loadReasons();
  if (id !== props.placeId) return null;
  if (read.status !== 'ok')
    return 'Saved, but the status could not be read again.';
  emit('changed', read.placeStatus);
  return null;
}

/** Save the open form: hide or flag the place, or change the reason or note. */
async function submit() {
  const kind = form.value;
  const text = reason.value.trim();
  if (!kind || !text) return;
  const extra = note.value.trim() || null;
  formError.value =
    (await run(kind, () =>
      kind === 'withdrawal'
        ? setPlaceWithdrawn(props.placeId, text, extra)
        : setPlaceAttention(props.placeId, text, extra)
    )) ?? '';
  if (!formError.value) form.value = null;
}

/** Put the place back on the map and in the lists. */
async function restore() {
  error.value =
    (await run('withdrawal', () => setPlaceWithdrawn(props.placeId, null))) ??
    '';
}

/** Make the area a management unit, or an additional designation. */
async function changeRole() {
  const next =
    props.placeStatus.areaRole === 'additional_designation'
      ? 'management_unit'
      : 'additional_designation';
  error.value =
    (await run('role', () => setAreaRole(props.placeId, next))) ?? '';
}

/** Clear the flag. */
async function clearFlag() {
  error.value =
    (await run('attention', () => setPlaceAttention(props.placeId, null))) ??
    '';
}
</script>

<template>
  <div class="status">
    <PlaceBoundaryReview :place-id="placeId" :hidden="placeStatus.withdrawn" />

    <section class="status-place" aria-labelledby="status-place">
      <p id="status-place" class="map-section status-heading">Place</p>
      <p v-if="placeStatus.areaRole" class="status-note status-role">
        {{
          placeStatus.areaRole === 'additional_designation'
            ? 'Additional designation: on its unit’s profile and in search, not on the default map.'
            : 'Management unit.'
        }}
      </p>
      <!-- The reasons are tagged under the place's name; only the notes show here. -->
      <p
        v-if="placeStatus.withdrawn && placeStatus.withdrawalNote"
        class="status-note"
      >
        Hidden: {{ placeStatus.withdrawalNote }}
      </p>
      <p v-if="placeStatus.attentionNote" class="status-note">
        Follow-up: {{ placeStatus.attentionNote }}
      </p>
      <p v-if="error" class="status-error" role="alert">{{ error }}</p>
      <div class="status-actions">
        <template v-if="placeStatus.withdrawn">
          <Button
            type="button"
            size="sm"
            variant="outline"
            :disabled="busy"
            @click="openForm('withdrawal')"
          >
            Edit hiding
          </Button>
          <Button type="button" size="sm" :disabled="busy" @click="restore">
            Show on map
          </Button>
        </template>
        <Button
          v-else
          type="button"
          size="sm"
          variant="outline"
          :disabled="busy"
          @click="openForm('withdrawal')"
        >
          Hide from map
        </Button>
        <Button
          v-if="
            !placeStatus.withdrawn &&
            (placeStatus.onAnotherUnit ||
              placeStatus.areaRole === 'additional_designation')
          "
          type="button"
          size="sm"
          variant="outline"
          :disabled="busy"
          @click="changeRole"
        >
          {{
            placeStatus.areaRole === 'additional_designation'
              ? 'Make it a management unit'
              : 'Make it an additional designation'
          }}
        </Button>
        <template v-if="placeStatus.attentionReason">
          <Button
            type="button"
            size="sm"
            variant="outline"
            :disabled="busy"
            @click="openForm('attention')"
          >
            Edit flag
          </Button>
          <Button type="button" size="sm" :disabled="busy" @click="clearFlag">
            Clear flag
          </Button>
        </template>
        <Button
          v-else
          type="button"
          size="sm"
          variant="outline"
          :disabled="busy"
          @click="openForm('attention')"
        >
          Flag for follow-up
        </Button>
      </div>
    </section>

    <EditDialog
      v-model:open="formOpen"
      :title="form ? FORM_TITLE[form] : ''"
      :description="form ? FORM_DESCRIPTION[form] : ''"
      :submit-label="editingStored ? 'Save' : form ? FORM_TITLE[form] : ''"
      :submit-disabled="!reason.trim()"
      :busy="busy"
      :error="formError"
      @submit="submit"
    >
      <template v-if="form">
        <label class="status-field" :for="`${uid}-reason`">
          <span class="status-label">Reason</span>
          <PlaceSuggestInput
            :id="`${uid}-reason`"
            v-model="reason"
            :name="`${form}-reason`"
            placeholder="Choose or type a reason"
            show-all
            :options="reasons[form]"
            :maxlength="STATUS_REASON_MAX"
          />
        </label>
        <label class="status-field" :for="`${uid}-note`">
          <span class="status-label">Note (optional)</span>
          <textarea
            :id="`${uid}-note`"
            v-model="note"
            class="status-input"
            :name="`${form}-note`"
            rows="3"
            :maxlength="STATUS_NOTE_MAX"
          />
        </label>
      </template>
    </EditDialog>
  </div>
</template>

<style scoped>
.status {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.status-place {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.status-heading,
.status-note {
  margin: 0;
}

.status-note,
.status-label {
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted-foreground);
  overflow-wrap: anywhere;
}

.status-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-input {
  width: 100%;
  min-height: 36px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font: inherit;
  font-size: 14px;
  resize: vertical;
}

.status-input:focus-visible {
  outline: 2px solid var(--foreground, #24312c);
  outline-offset: 2px;
}

.status-error {
  margin: 0;
  font-size: 12px;
  color: var(--destructive, #b42318);
}

.status-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
