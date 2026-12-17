<script setup lang="ts">
import { Leaf, TreeDeciduous } from '@lucide/vue';

/**
 * The mark of one end of a link in edit mode: a green tree for the open place,
 * a blue leaf for the related place on a card. It stands for the place's name
 * in the decisions and the shares, as overlapping places can share a name.
 */
withDefaults(
  defineProps<{
    end: 'open' | 'related';
    /** The place's name, for a screen reader and the tooltip. */
    name: string;
    size?: number;
  }>(),
  { size: 16 }
);
</script>

<template>
  <span
    class="place-mark"
    :class="`is-${end}`"
    role="img"
    :aria-label="name"
    :title="name"
  >
    <component
      :is="end === 'open' ? TreeDeciduous : Leaf"
      :size="size"
      :stroke-width="2.25"
      aria-hidden="true"
    />
  </span>
</template>

<style scoped>
.place-mark {
  display: inline-flex;
  flex: none;
  vertical-align: -3px;
}

.is-open {
  color: #1f7a3f;
}

.is-related {
  color: #1d5fb8;
}
</style>
