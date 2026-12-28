<script setup lang="ts">
import { ref } from 'vue';
import { Info, X } from '@lucide/vue';
import { buildSourceRows, catalog } from '@/catalog';
import LayerIcon from '@/components/LayerIcon.vue';
import { canSendFeedback, openFeedback, track } from '@/plugins/posthog';

/** The published layers, from src/catalog/layers.json. */
const layerRows = buildSourceRows(catalog);

/** Where the places come from. Each profile names its own source as well. */
const placeRows = [
  {
    title: 'Conservation areas, World Heritage, Ramsar and UNESCO-MAB sites',
    years: '',
    source: {
      name: 'UNEP-WCMC and IUCN, World Database on Protected and Conserved Areas (WDPCA)',
      url: 'https://www.protectedplanet.net/',
    },
  },
  {
    title:
      'Units in eastern Central African Republic and Nord-Ubangi (DR Congo)',
    years: '',
    source: {
      name: 'The 2026 land-use plan and the SSD-NUF/ADD-FNU units, named on each profile',
    },
  },
  {
    title: 'Ecoregions',
    years: '2017',
    source: {
      name: 'RESOLVE Ecoregions 2017, Dinerstein et al.',
      url: 'https://ecoregions.appspot.com/',
    },
  },
];

const dialog = ref<HTMLDialogElement | null>(null);

/** Shown only where the feedback survey can open. */
const feedback = canSendFeedback();

/** Open the about dialog. */
function open() {
  dialog.value?.showModal();
  track('panel_opened', { panel: 'about' });
}

/** Close About and open the feedback survey in its place. */
function sendFeedback() {
  close();
  openFeedback();
}

/** Close the about dialog. */
function close() {
  dialog.value?.close();
}
</script>

<template>
  <button
    type="button"
    class="info-trigger"
    title="More info"
    aria-label="More info"
    @click="open"
  >
    <Info :size="13" aria-hidden="true" />
  </button>
  <dialog ref="dialog" class="info-dialog" aria-labelledby="about-title">
    <header class="info-header">
      <h2 id="about-title" class="panel-heading">About Sooty Earth</h2>
      <button
        type="button"
        class="map-control map-icon"
        aria-label="Close"
        title="Close"
        @click="close"
      >
        <X aria-hidden="true" />
      </button>
    </header>
    <div class="info-body">
      <p>
        Sooty Earth maps the remaining old-growth biodiversity areas seen from
        space, and the places set aside to protect it.
      </p>
      <p>
        <strong>Landscape</strong>
        turns the layers on: buildings, tree cover loss, fire, mines, cropland,
        roads and railways, energy, oil and gas, and dams, and tree height. The
        <strong>timeline</strong>
        steps through the years from 2015.
        <strong>Places</strong>
        lists conservation areas, ecoregions, and World Heritage, Ramsar and
        UNESCO-MAB sites, each with a profile of the land inside it. What each
        layer shows, and where it stops, is in its settings card in Landscape.
      </p>
      <p>
        Email
        <a href="mailto:top.map4835@fastmail.com">top.map4835@fastmail.com</a>
        with a better or more recent dataset, or anything that looks wrong.
      </p>
      <p v-if="feedback">
        Or
        <button type="button" class="info-link" @click="sendFeedback">
          send feedback
        </button>
        from here, about anything that got in your way.
      </p>

      <h3 class="map-section">Layers</h3>
      <ul class="info-sources">
        <li v-for="row in layerRows" :key="row.title" class="info-source">
          <span class="info-source-title">
            <LayerIcon v-if="row.icon" :name="row.icon" :size="16" />
            {{ row.title }}
          </span>
          <span class="info-source-years">{{ row.years }}</span>
          <a
            v-if="row.source.url"
            class="info-source-name"
            :href="row.source.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ row.source.name }}
          </a>
          <span v-else class="info-source-name">{{ row.source.name }}</span>
        </li>
      </ul>

      <h3 class="map-section">Places</h3>
      <ul class="info-sources">
        <li v-for="row in placeRows" :key="row.title" class="info-source">
          <span class="info-source-title">{{ row.title }}</span>
          <span class="info-source-years">{{ row.years }}</span>
          <a
            v-if="row.source.url"
            class="info-source-name"
            :href="row.source.url"
            target="_blank"
            rel="noopener noreferrer"
          >
            {{ row.source.name }}
          </a>
          <span v-else class="info-source-name">{{ row.source.name }}</span>
        </li>
      </ul>
    </div>
  </dialog>
</template>

<style scoped>
/* A small icon at the end of the status strip. */
.info-trigger {
  display: grid;
  flex: none;
  width: 16px;
  height: 16px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #24312c;
  box-shadow: none;
  cursor: pointer;
}

.info-trigger:hover {
  background: var(--accent);
}

.info-trigger:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 1px;
}

/* A map panel, read from the left like every other panel. */
.info-dialog {
  width: min(720px, calc(100vw - 24px));
  max-height: min(85dvh, 900px);
  padding: 0;
  border: 1px solid var(--border);
  border-radius: var(--map-panel-radius);
  background: var(--background);
  color: var(--foreground);
  text-align: left;
}

.info-dialog::backdrop {
  background: rgba(36, 49, 44, 0.28);
}

.info-header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: var(--map-panel-padding) var(--map-panel-padding) 12px;
  background: var(--background);
}

.info-body {
  padding: 0 var(--map-panel-padding) var(--map-panel-padding);
  font-size: 14px;
  line-height: 1.5;
}

.info-body p {
  max-width: 62ch;
  margin: 0 0 12px;
}

.info-body a,
.info-link {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: var(--border);
  text-underline-offset: 2px;
}

.info-link {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
}

.info-body a:hover,
.info-link:hover {
  text-decoration-color: currentColor;
}

.info-body .map-section {
  margin: 20px 0 6px;
}

.info-sources {
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Layer, years, source: one row each, columns lined up. */
.info-source {
  display: grid;
  grid-template-columns: 10rem 6rem minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 8px 0;
  border-top: 1px solid var(--border);
  font-size: 13px;
}

.info-source-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.info-source-years {
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.info-source-name {
  color: var(--muted-foreground);
}

/* A phone: the layer and its years on one line, the source under them. */
@media (max-width: 720px) {
  .info-source {
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 2px;
  }

  .info-source-name {
    grid-column: 1 / -1;
  }
}
</style>
