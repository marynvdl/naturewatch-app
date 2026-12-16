import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { clearDams } from '@/catalog/dams';
import {
  loadApprovedDamEdits,
  type ApprovedDamEdit,
  type DamTarget,
  type StoredDamEdit,
} from '@/corrections/damEdits';

/**
 * The approved dam edits the map draws over its tiles, the dam open in the
 * edit form, and the edit chosen in the Corrections list.
 */
const useDamEditsStore = defineStore('damEdits', () => {
  const approved = ref<ApprovedDamEdit[]>([]);
  /** The dam open in the edit form. */
  const editing = ref<DamTarget | null>(null);
  /** The edit chosen in the list. The map marks it. */
  const chosen = ref<StoredDamEdit | null>(null);
  /** Goes up after a save or a review, so the list and an open card read again. */
  const version = ref(0);
  let read = false;
  let request = 0;

  /** The approved year of each edited dam, by dam_id. */
  const years = computed<Record<string, number>>(() =>
    Object.fromEntries(
      approved.value
        .filter(edit => edit.field === 'since')
        .map(edit => [edit.dam_id, Number(edit.value)])
    )
  );
  const ids = computed(() => new Set(approved.value.map(edit => edit.dam_id)));

  /** Read the approved edits. A read that fails keeps what is known. */
  async function reload() {
    const current = ++request;
    const edits = await loadApprovedDamEdits().catch(() => null);
    if (!edits || current !== request) return;
    read = true;
    approved.value = edits;
  }

  /** Read the approved edits once, when the Dams layer is first on. */
  async function ensure() {
    if (!read) await reload();
  }

  /** Read everything again after a save or a review. */
  async function changed() {
    clearDams();
    await reload();
    version.value += 1;
  }

  return { approved, years, ids, editing, chosen, version, ensure, changed };
});

export default useDamEditsStore;
