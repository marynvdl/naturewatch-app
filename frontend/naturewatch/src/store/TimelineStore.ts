import { defineStore } from 'pinia';
import { ref, type Ref } from 'vue';
import { timelineRange } from '@/catalog';
import { track } from '@/plugins/posthog';

const useTimelineStore = defineStore('timeline', () => {
  // State
  /** Loading overlay */
  const visible: Ref<boolean> = ref(false);
  const activeYear: Ref<number> = ref(timelineRange.max);
  const lastActiveYear: Ref<number> = ref(timelineRange.min);
  /** The lanes above the slider. Closed until asked for, and on a map click. */
  const lanesOpen: Ref<boolean> = ref(false);
  let tileWait: () => Promise<void> = () => Promise.resolve();

  // Getters

  // Actions
  /**
   * Set timeline visibility to true or false
   * @param setVisible
   */
  function toggleTimelineVisibility(setVisible: boolean): void {
    visible.value = setVisible;
  }

  /**
   * Open or close the lanes above the slider.
   * @param open - True to open them.
   */
  function setLanesOpen(open: boolean): void {
    if (open && !lanesOpen.value) track('panel_opened', { panel: 'lanes' });
    lanesOpen.value = open;
  }

  /**
   * Set the active year and remember the year it replaces.
   * @param {number} newYear - The year to be set as the active year.
   */
  function setActiveYear(newYear: number): void {
    if (newYear === activeYear.value) return;
    lastActiveYear.value = activeYear.value;
    activeYear.value = newYear;
  }

  /**
   * Move the active year while the slider is still moving.
   * The year from before that move stays in place until the slider is released.
   * @param {number} newYear - The year under the slider thumb.
   */
  function previewActiveYear(newYear: number): void {
    activeYear.value = newYear;
  }

  /**
   * Remember the year that was selected before the latest slider change.
   * @param {number} year - The year to return to.
   */
  function setPreviousYear(year: number): void {
    lastActiveYear.value = year;
  }

  /**
   * Let the map report when the tiles in view have finished loading.
   * @param {() => Promise<void>} wait - Resolves once those tiles are ready.
   */
  function bindTileWait(wait: () => Promise<void>): void {
    tileWait = wait;
  }

  /** Wait until the tiles for the current view have loaded. */
  function waitForTiles(): Promise<void> {
    return tileWait();
  }

  return {
    visible,
    activeYear,
    lastActiveYear,
    lanesOpen,
    toggleTimelineVisibility,
    setLanesOpen,
    setActiveYear,
    previewActiveYear,
    setPreviousYear,
    bindTileWait,
    waitForTiles,
  };
});

export default useTimelineStore;
