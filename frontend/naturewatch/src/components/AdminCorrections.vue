<script setup lang="ts">
import AdminCorrectionList from '@/components/AdminCorrectionList.vue';
import AdminDamEditList from '@/components/AdminDamEditList.vue';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@/components/ui/segmented-control';
import useCorrectionsStore from '@/store/CorrectionsStore';

/** The Corrections list in the Places panel: corrections drawn as areas, or dam edits. */
const corrections = useCorrectionsStore();

/**
 * Switch the list. Pressing the open one again keeps it.
 * @param next - The list pressed.
 */
function setKind(next: unknown) {
  if (next === 'areas' || next === 'dams') corrections.kind = next;
}
</script>

<template>
  <SegmentedControl
    :model-value="corrections.kind"
    type="single"
    variant="outline"
    size="sm"
    aria-label="Kind of correction"
    @update:model-value="setKind"
  >
    <SegmentedControlItem value="areas">Areas</SegmentedControlItem>
    <SegmentedControlItem value="dams">Dams</SegmentedControlItem>
  </SegmentedControl>
  <AdminCorrectionList v-if="corrections.kind === 'areas'" />
  <AdminDamEditList v-else />
</template>
