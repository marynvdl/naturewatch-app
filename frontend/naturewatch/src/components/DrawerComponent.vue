<script setup lang="ts">
import { catalog } from '@/catalog';
import useMapLayerStore from '@/store/MapLayerStore';
import useTimelineStore from '@/store/TimelineStore';
import { useMediaQuery } from '@vueuse/core';
import { PHONE } from '@/components/screenTiers';
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { Eye, EyeOff, Info, Settings } from '@lucide/vue';
import LayerIcon from '@/components/LayerIcon.vue';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { featureFilterOptions } from '@/catalog/featureLayers';
import type MapLayer from '@/interfaces/MapLayerInterface';

const mapLayerStore = useMapLayerStore();
const timelineStore = useTimelineStore();

const mapLayers = computed(() => mapLayerStore.MapLayers);
const layerGroups = computed(() =>
  catalog.groups
    .map(group => ({
      id: group.id,
      title: group.title,
      layers: mapLayers.value.filter(
        layer => layer.group === group.id && layer.active
      ),
    }))
    .filter(group => group.layers.length > 0)
);

const toggleLayerVisibility = mapLayerStore.toggleLayerVisibility;
const visibleMapLayers = computed(() => mapLayerStore.getVisibleLayers());
const toggleTimelineVisibility = timelineStore.toggleTimelineVisibility;

/** Filter toggles for a layer's features, one per colour. */
const filterOptions = new Map(
  catalog.layers
    .filter(layer => layer.tiles.features)
    .map(layer => [layer.title, featureFilterOptions(layer.tiles.features!)])
);

/** Dot colour of a raster toggle: the raster's own colour on the monochrome basemap. */
const rasterColor = new Map(
  catalog.layers
    .filter(layer => layer.tiles.rasterToggle)
    .map(layer => [
      layer.title,
      layer.tiles.sharePaint?.color ?? layer.display.color ?? '#3a3935',
    ])
);

/** Whether a toggle's groups are on. */
function filterOn(item: MapLayer, ids: string[]): boolean {
  return !ids.some(id => item.feature_groups_off?.includes(id));
}

const infoByTitle = new Map(
  catalog.layers.map(layer => [layer.title, layer.info])
);
const infoTitle = ref<string | null>(null);
const layerPanel = ref<HTMLElement | null>(null);
const settingsSideOffset = ref(8);
const isNarrow = useMediaQuery(PHONE);
/** Sit next to the gear while info is open so the wider card can use the viewport. */
const popoverSideOffset = computed(() =>
  infoTitle.value || isNarrow.value ? 8 : settingsSideOffset.value
);
/**
 * On a small screen there is no room left of the panel, so the card, with or
 * without its info, drops under the gear instead of clipping left.
 */
const popoverSide = computed(() => (isNarrow.value ? 'bottom' : 'left'));
const popoverAlign = computed(() => (isNarrow.value ? 'end' : 'start'));

/** Keep the settings card to the left of the layers panel, clear of the buttons. */
function placeSettingsBesidePanel() {
  const panel = layerPanel.value;
  if (!panel) return;
  const padRight = parseFloat(getComputedStyle(panel).paddingRight) || 0;
  settingsSideOffset.value = Math.round(panel.offsetWidth - padRight - 20 + 8);
}

onMounted(() => {
  placeSettingsBesidePanel();
  window.addEventListener('resize', onPopoverViewportChange);
});

onUnmounted(() => {
  window.removeEventListener('resize', onPopoverViewportChange);
});

let fitTimer = 0;

/**
 * Read the translate from a computed CSS matrix.
 * @param transform - getComputedStyle transform value
 */
function matrixTranslate(transform: string): { x: number; y: number } {
  const match = transform.match(/matrix(?:3d)?\(([^)]+)\)/);
  if (!match) return { x: 0, y: 0 };
  const n = match[1].split(',').map(value => parseFloat(value.trim()));
  if (n.length === 6) return { x: n[4], y: n[5] };
  if (n.length === 16) return { x: n[12], y: n[13] };
  return { x: 0, y: 0 };
}

/** Keep an open info card inside the viewport, scrolling if the copy is long. */
function fitWidePopover() {
  const el = document.querySelector(
    '.layer-popover.is-wide'
  ) as HTMLElement | null;
  const wrap = el?.parentElement;
  if (!el || !wrap) return;
  const pad = 12;
  const maxBox = window.innerHeight - pad * 2;
  el.style.setProperty('max-height', `${Math.max(160, maxBox)}px`, 'important');

  const rect = wrap.getBoundingClientRect();
  let dy = 0;
  let dx = 0;
  if (rect.bottom > window.innerHeight - pad) {
    dy = window.innerHeight - pad - rect.bottom;
  }
  if (rect.top + dy < pad) dy = pad - rect.top;
  if (rect.left + dx < pad) dx = pad - rect.left;
  else if (rect.right + dx > window.innerWidth - pad) {
    dx = window.innerWidth - pad - rect.right;
  }
  if (dx || dy) {
    const { x, y } = matrixTranslate(getComputedStyle(wrap).transform);
    wrap.style.transform = `translate(${x + dx}px, ${y + dy}px)`;
  }

  const after = wrap.getBoundingClientRect();
  const room = window.innerHeight - Math.max(pad, after.top) - pad;
  el.style.setProperty(
    'max-height',
    `${Math.max(160, Math.min(room, maxBox))}px`,
    'important'
  );
}

/** Wait for the popover to finish placing, then clamp it to the viewport. */
function scheduleFitWidePopover() {
  window.clearTimeout(fitTimer);
  nextTick(() => {
    requestAnimationFrame(() => requestAnimationFrame(fitWidePopover));
    fitTimer = window.setTimeout(fitWidePopover, 120);
  });
}

/** Re-place the settings card and keep open info inside the viewport. */
function onPopoverViewportChange() {
  placeSettingsBesidePanel();
  if (infoTitle.value) scheduleFitWidePopover();
}

/** Show or hide the description inside the open settings panel. */
function toggleInfo(title: string) {
  infoTitle.value = infoTitle.value === title ? null : title;
  if (infoTitle.value) scheduleFitWidePopover();
}

/** Close the description when its settings panel closes. */
function onSettings(title: string, open: boolean) {
  if (open) placeSettingsBesidePanel();
  if (!open && infoTitle.value === title) infoTitle.value = null;
}

/** Turn a layer on or off, and show the timeline only while one is on. */
function handleButtonClick(title: string) {
  toggleLayerVisibility(title);
  toggleTimelineVisibility(visibleMapLayers.value.length > 0);
}

/** The layers Turn all off hid, which the same button turns back on. */
const lastHidden = computed(() => mapLayerStore.lastHidden);

/** The toggle has work only while a layer is on or a set is remembered. */
const canToggleAll = computed(
  () => visibleMapLayers.value.length > 0 || lastHidden.value.length > 0
);

/** Turn every layer off with the timeline, or turn the same layers back on. */
function toggleAll() {
  if (visibleMapLayers.value.length > 0) {
    mapLayerStore.hideAllLayers();
    toggleTimelineVisibility(false);
    return;
  }
  mapLayerStore.restoreLayers(lastHidden.value);
  toggleTimelineVisibility(visibleMapLayers.value.length > 0);
}

/** Keep the map opacity in step with the settings slider. */
function onOpacity(title: string, value: unknown) {
  if (!Array.isArray(value)) return;
  const next = value[0];
  if (typeof next !== 'number') return;
  mapLayerStore.updateLayerOpacity(title, next);
}
</script>

<template>
  <div class="layer-column nw">
    <div ref="layerPanel" class="layer-panel map-panel">
      <div class="layer-head">
        <h2 class="panel-heading">Landscape</h2>
        <button
          type="button"
          class="hide-all map-control map-icon"
          :class="{ 'is-idle': !canToggleAll }"
          :aria-label="
            visibleMapLayers.length > 0
              ? 'Turn all layers off'
              : 'Turn the same layers back on'
          "
          :title="
            visibleMapLayers.length > 0
              ? 'Turn all layers off'
              : 'Turn the same layers back on'
          "
          @click="toggleAll"
        >
          <EyeOff v-if="visibleMapLayers.length > 0" aria-hidden="true" />
          <Eye v-else aria-hidden="true" />
        </button>
      </div>
      <div class="layer-list">
        <template v-for="group in layerGroups" :key="group.id">
          <h3 class="group-label map-section">{{ group.title }}</h3>
          <template v-for="item in group.layers" :key="item.title">
            <button
              type="button"
              class="layer-button map-control"
              :class="{ 'is-on': item.visible }"
              :style="{ '--layer': item.button_color }"
              :aria-pressed="item.visible"
              @click="handleButtonClick(item.title)"
            >
              <LayerIcon :name="item.icon" :size="16" />
              <span>{{ item.title }}</span>
            </button>
            <div class="settings-slot">
              <Popover
                v-if="item.visible"
                @update:open="open => onSettings(item.title, open)"
              >
                <PopoverTrigger as-child>
                  <button
                    type="button"
                    class="layer-settings"
                    :aria-label="`Settings for ${item.title}`"
                  >
                    <Settings />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  :key="infoTitle === item.title ? 'info' : 'settings'"
                  :side="popoverSide"
                  :align="popoverAlign"
                  :avoid-collisions="true"
                  :collision-padding="12"
                  :side-offset="popoverSideOffset"
                  :class="[
                    'layer-popover nw:z-[1200] nw:gap-3 nw:shadow-none',
                    infoTitle === item.title ? 'is-wide' : '',
                  ]"
                >
                  <div
                    class="nw:flex nw:items-center nw:justify-between nw:gap-2"
                  >
                    <p class="nw:text-sm nw:font-medium">{{ item.title }}</p>
                    <button
                      v-if="
                        infoByTitle.get(item.title)?.content ||
                        infoByTitle.get(item.title)?.subtitle
                      "
                      type="button"
                      class="layer-info-button"
                      :aria-expanded="infoTitle === item.title"
                      :aria-label="`About ${item.title}`"
                      @click="toggleInfo(item.title)"
                    >
                      <Info />
                    </button>
                  </div>
                  <div class="nw:flex nw:flex-col nw:gap-2">
                    <div class="nw:flex nw:items-center nw:justify-between">
                      <p class="nw:text-xs nw:text-muted-foreground">Opacity</p>
                      <p class="nw:text-xs nw:text-muted-foreground">
                        {{ item.opacity }}%
                      </p>
                    </div>
                    <Slider
                      :model-value="[item.opacity]"
                      :min="0"
                      :max="100"
                      :step="5"
                      :aria-label="`${item.title} opacity`"
                      @update:model-value="
                        value => onOpacity(item.title, value)
                      "
                    />
                  </div>
                  <div
                    v-if="filterOptions.get(item.title)"
                    class="nw:flex nw:flex-col nw:gap-2"
                  >
                    <p class="nw:text-xs nw:text-muted-foreground">Kinds</p>
                    <div class="kind-filter">
                      <button
                        v-if="item.raster_toggle"
                        type="button"
                        class="kind-toggle map-control"
                        :class="{ 'is-on': !item.raster_off }"
                        :aria-pressed="!item.raster_off"
                        @click="
                          mapLayerStore.setRasterShown(
                            item.title,
                            Boolean(item.raster_off)
                          )
                        "
                      >
                        <span
                          class="kind-dot"
                          :style="{ background: rasterColor.get(item.title) }"
                          aria-hidden="true"
                        />
                        {{ item.raster_toggle }}
                      </button>
                      <button
                        v-for="option in filterOptions.get(item.title)"
                        :key="option.color"
                        type="button"
                        class="kind-toggle map-control"
                        :class="{ 'is-on': filterOn(item, option.ids) }"
                        :aria-pressed="filterOn(item, option.ids)"
                        @click="
                          mapLayerStore.setFeatureGroups(
                            item.title,
                            option.ids,
                            !filterOn(item, option.ids)
                          )
                        "
                      >
                        <span
                          class="kind-dot"
                          :style="{ background: option.color }"
                          aria-hidden="true"
                        />
                        {{ option.label }}
                      </button>
                    </div>
                  </div>
                  <div
                    v-if="infoTitle === item.title"
                    class="nw:flex nw:flex-col nw:gap-1"
                  >
                    <p
                      v-if="infoByTitle.get(item.title)?.subtitle"
                      class="nw:text-sm nw:text-muted-foreground"
                    >
                      {{ infoByTitle.get(item.title)?.subtitle }}
                    </p>
                    <!-- Catalog copy. The info field is authored HTML, same as the About dialog. -->
                    <!-- eslint-disable vue/no-v-html -->
                    <div
                      v-if="infoByTitle.get(item.title)?.content"
                      class="layer-info nw:text-xs nw:leading-relaxed nw:text-muted-foreground"
                      v-html="infoByTitle.get(item.title)?.content"
                    />
                    <!-- eslint-enable vue/no-v-html -->
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.kind-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* The heading, then the toggle, left of the corner circle. */
.layer-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-right: 40px;
}

/* With nothing to toggle, it keeps its space, so the panel never changes width. */
.hide-all.is-idle {
  visibility: hidden;
}

.layer-panel .layer-head .panel-heading {
  flex: 1;
  padding-right: 0;
}

.kind-toggle {
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
}

/* A light ring keeps a light or dark dot visible on either button state. */
.kind-dot {
  width: 9px;
  height: 9px;
  flex: none;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 70%);
}
.layer-column {
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

.layer-panel {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  width: max-content;
}

.layer-list {
  /* Scrolls when the panel is capped, so the heading stays in view. */
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  /* Room for the focus outline, and a short fade where rows scroll out of view. */
  padding: 8px 3px;
  margin: 0 -3px;
  mask-image: linear-gradient(
    to bottom,
    transparent,
    #000 8px,
    #000 calc(100% - 8px),
    transparent
  );
  display: grid;
  grid-template-columns: max-content 20px;
  column-gap: 6px;
  row-gap: 6px;
  align-items: center;
}

.group-label {
  grid-column: 1 / -1;
  margin: 8px 0 2px;
}

.group-label:first-child {
  margin-top: 0;
}

.layer-button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: max-content;
  min-width: 100%;
  text-align: left;
}

.settings-slot {
  width: 20px;
  height: 20px;
}

.layer-settings {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #f8f9f9;
  color: #3a3935;
  box-shadow: none;
}

.layer-settings :deep(svg) {
  width: 12px;
  height: 12px;
}

.layer-info-button {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: #f8f9f9;
  color: #3a3935;
}

.layer-info-button svg {
  width: 12px;
  height: 12px;
}

.layer-info-button[aria-expanded='true'] {
  background: var(--on);
}

.layer-info {
  overflow-wrap: anywhere;
}

.layer-info :deep(a) {
  color: inherit;
  text-decoration: underline;
}

.layer-info :deep(p) {
  margin: 0.5rem 0 0;
}

.layer-info :deep(ul) {
  margin: 0.5rem 0 0;
  padding-left: 1.1rem;
}
</style>
