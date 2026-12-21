import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import type { MultiPolygon } from 'geojson';
import type { StoredCorrection } from '@/corrections/api';

/** The correction chosen in the Corrections list, and when the corrections change. */
const useCorrectionsStore = defineStore('corrections', () => {
  /** The correction chosen in the list. The map draws it thicker, even when rejected. */
  const chosen = ref<StoredCorrection | null>(null);
  /** Which list is open: corrections drawn as areas, or dam edits. */
  const kind = ref<'areas' | 'dams'>('areas');
  /** Goes up after a save, a review, or a photo change, so the list and outlines read again. */
  const version = ref(0);
  /** The chosen correction's shape while Edit shape is open, or null. */
  const shapeEdit = shallowRef<MultiPolygon | null>(null);
  /** The shape as the map's draw tool last left it. */
  const shapeEdited = shallowRef<MultiPolygon | null>(null);

  /** Say that the corrections changed. */
  function changed() {
    version.value += 1;
  }

  return { chosen, kind, version, shapeEdit, shapeEdited, changed };
});

export default useCorrectionsStore;
