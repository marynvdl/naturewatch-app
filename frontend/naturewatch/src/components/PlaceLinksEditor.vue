<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxRoot,
  ComboboxViewport,
} from 'reka-ui';
import { Plus } from '@lucide/vue';
import EditDialog from '@/components/EditDialog.vue';
import PlaceCard from '@/components/PlaceCard.vue';
import PlaceMark from '@/components/PlaceMark.vue';
import { Button } from '@/components/ui/button';
import {
  LINK_CHOICES,
  DESIGNATIONS_LABEL,
  DESIGNATION_OF_LABEL,
  groupByRelationship,
  largestFirst,
  linkLabel,
  loadPlaceLinks,
  searchPlaces,
  setPlaceRelationship,
  type LinkStatus,
  type PlaceLink,
  type PlaceSummary,
} from '@/places/api';
import { formatPercent, placeTypeLabel } from '@/places/display';
import { mainPhotoOf, requestMainPhotos } from '@/places/mainPhotos';
import { reviewOverlap, type OverlapDecision } from '@/places/overlapReview';
import {
  loadPlaceStatus,
  setAreaRole,
  type PlaceStatus,
} from '@/places/status';
import usePlacesStore from '@/store/PlacesStore';

const props = defineProps<{
  placeId: string;
  /** This place's name, which the decisions and shares use. */
  placeName: string;
  /** This place's type. An overlap's decisions need two conservation areas. */
  placeTypeId?: string | null;
  /** The place's status, for its role. Null until read. */
  placeStatus?: PlaceStatus | null;
}>();

const placesStore = usePlacesStore();

const emit = defineEmits<{
  /** A link was added or its status changed. */
  changed: [];
  /** The other place of a link was chosen. Open it. */
  open: [id: string];
  /** The pointer or focus entered or left a link's card. */
  highlight: [id: string, on: boolean];
  /** The area's role changed. */
  statusChanged: [placeStatus: PlaceStatus];
}>();

/** Links shown at once in each group. */
const LINK_STEP = 20;
/** Wait this long after typing before searching. */
const SEARCH_DELAY_MS = 250;

/** How each origin reads under a card. */
const ORIGIN_LABEL: Record<PlaceLink['origin'], string> = {
  manual: 'Added by an admin',
  derived: 'Derived from the boundaries',
  imported: 'Imported',
};

/** One group of the list: a status, or one relationship of the confirmed links. */
interface LinkGroup {
  key: string;
  label: string;
  status: LinkStatus;
  links: PlaceLink[];
}

/** Text with the marks of the two places in it. */
type Marked = (string | { mark: 'open' | 'related' })[];

/** One button under a card: a status to set, or a decision on a proposed link. */
type LinkAction =
  | { kind: 'status'; status: LinkStatus; label: string }
  | {
      kind: 'decision';
      decision: OverlapDecision;
      /** What the button does, with the places' names where it shows marks. */
      label: string;
      marked?: Marked;
    };

/** The decisions about the place on the card, not the link alone. */
const ABOUT_CARD: OverlapDecision[] = ['replaced', 'additional_designation'];
const BACK_TO_REVIEW: LinkAction = {
  kind: 'decision',
  decision: 'undo',
  label: 'Back to review',
};
const CONSERVATION_AREA = 'conservation_area';

/** The statuses a reviewed link can be set to, in order. */
const ACTIONS: Record<
  Exclude<LinkStatus, 'proposed'>,
  { status: LinkStatus; label: string }[]
> = {
  confirmed: [
    { status: 'rejected', label: 'Reject' },
    { status: 'retired', label: 'Retire' },
  ],
  rejected: [
    { status: 'confirmed', label: 'Confirm' },
    { status: 'retired', label: 'Retire' },
  ],
  retired: [],
};

const links = ref<PlaceLink[]>([]);
const status = ref<'loading' | 'ok' | 'error'>('loading');
/** Cards shown in each group, by its key. */
const shown = ref<Record<string, number>>({});
/** The link being saved, so its buttons are disabled. */
const busyId = ref<string | null>(null);
const linkError = ref<{ id: string; message: string } | null>(null);

/** The add form's dialog is open. */
const addOpen = ref(false);
const choiceIndex = ref(0);
const query = ref('');
const results = ref<PlaceSummary[]>([]);
const searching = ref(false);
const chosen = ref<PlaceSummary | null>(null);
const adding = ref(false);
const addError = ref('');
/** A role change is being saved. */
const roleBusy = ref(false);
const roleError = ref('');

/** The link types offered: an additional designation only between conservation areas. */
const choices = computed(() =>
  LINK_CHOICES.filter(
    choice => !choice.designation || props.placeTypeId === CONSERVATION_AREA
  )
);
/** The chosen link type. */
const choice = computed(() => choices.value[choiceIndex.value] ?? null);
/** Search results the chosen link type can take. */
const offered = computed(() =>
  choice.value?.designation
    ? results.value.filter(item => item.place_type_id === CONSERVATION_AREA)
    : results.value
);

/** The chosen link read out from this place's side, with the marks. */
const readOut = computed(() =>
  chosen.value && choice.value
    ? { verb: choice.value.label.toLowerCase(), other: chosen.value.name }
    : null
);

/** Whether the role button shows: a published area on another unit, or a designation already. */
const roleButton = computed(() => {
  const current = props.placeStatus;
  return (
    !!current?.areaRole &&
    !current.withdrawn &&
    (current.onAnotherUnit || current.areaRole === 'additional_designation')
  );
});

/** Make the area a management unit, or an additional designation. */
async function changeRole() {
  const current = props.placeStatus;
  if (!current?.areaRole || roleBusy.value) return;
  const id = props.placeId;
  roleBusy.value = true;
  roleError.value = '';
  const message = await setAreaRole(
    id,
    current.areaRole === 'additional_designation'
      ? 'management_unit'
      : 'additional_designation'
  );
  if (message) {
    roleBusy.value = false;
    roleError.value = message;
    return;
  }
  const read = await loadPlaceStatus(id);
  roleBusy.value = false;
  roleChanged();
  if (id !== props.placeId) return;
  if (read.status !== 'ok') {
    roleError.value = 'Saved, but the status could not be read again.';
    return;
  }
  emit('statusChanged', read.placeStatus);
}

/** A role changed: the list and the map leave out the new designations. */
function roleChanged() {
  void placesStore.loadDesignations();
  placesStore.adminListVersion += 1;
}
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let searchAbort: AbortController | null = null;

/**
 * Proposed links first, then the confirmed ones in the Related tab's groups,
 * then the rejected and the retired ones. Each link appears once.
 */
const grouped = computed<LinkGroup[]>(() => {
  const byStatus = (status: LinkStatus, label: string): LinkGroup => ({
    key: status,
    label,
    status,
    links: links.value
      .filter(link => link.status === status)
      .sort(largestFirst),
  });
  return [
    byStatus('proposed', 'Proposed'),
    ...groupByRelationship(
      links.value.filter(link => link.status === 'confirmed')
    ).map(group => ({
      key: `confirmed:${group.label}`,
      label: group.label,
      status: 'confirmed' as const,
      links: group.links,
    })),
    byStatus('rejected', 'Rejected'),
    byStatus('retired', 'Retired'),
  ].filter(group => group.links.length > 0);
});

/** Whether a group's cards show the designation in place of the type. */
function isDesignationGroup(group: LinkGroup): boolean {
  return [DESIGNATIONS_LABEL, DESIGNATION_OF_LABEL].includes(group.label);
}

/**
 * Cards shown in one group.
 * @param key - The group's key.
 * @returns How many cards to show.
 */
function shownIn(key: string): number {
  return shown.value[key] ?? LINK_STEP;
}

/** Read the main photographs of the cards shown. */
watch(
  () =>
    grouped.value.flatMap(group =>
      group.links
        .slice(0, shownIn(group.key))
        .filter(link => link.otherName)
        .map(link => link.otherId)
    ),
  ids => requestMainPhotos(ids)
);

/** The line under a card: the relationship outside the confirmed groups, and the origin. */
function noteOf(link: PlaceLink, group: LinkGroup): string {
  return [
    group.status === 'confirmed' ? null : linkLabel(link.typeId, link.outward),
    ORIGIN_LABEL[link.origin] ?? link.origin,
  ]
    .filter(Boolean)
    .join(' · ');
}

const OPEN = { mark: 'open' } as const;
const RELATED = { mark: 'related' } as const;

/** The name of the place on a card. */
function otherNameOf(link: PlaceLink): string {
  return link.otherName ?? 'the other place';
}

/** The name a mark under a card stands for. */
function nameOf(mark: 'open' | 'related', link: PlaceLink): string {
  return mark === 'open' ? props.placeName : otherNameOf(link);
}

/**
 * The shares of a derived link: "leaf overlaps 100% with tree." The place more
 * inside the other comes first.
 */
function sharesOf(link: PlaceLink): Marked[] {
  const here = { mark: OPEN, share: link.coverage };
  const there = { mark: RELATED, share: link.otherCoverage };
  const order =
    (there.share ?? 0) > (here.share ?? 0) ? [there, here] : [here, there];
  return order.flatMap((end, index) => {
    if (end.share == null) return [];
    const percent = formatPercent(end.share * 100).replace(/\.0$/, '');
    return [
      [end.mark, ` overlaps ${percent}% with `, order[1 - index].mark, '.'],
    ];
  });
}

/** Read every link of the place. */
async function load() {
  const id = props.placeId;
  const read = await loadPlaceLinks(id);
  if (id !== props.placeId) return;
  if (read.status !== 'ok') {
    status.value = 'error';
    return;
  }
  links.value = read.links;
  status.value = 'ok';
}

watch(
  () => props.placeId,
  () => {
    status.value = 'loading';
    links.value = [];
    shown.value = {};
    linkError.value = null;
    resetForm();
    void load();
  },
  { immediate: true }
);

/** A button for a decision. */
function decisionButton(
  decision: OverlapDecision,
  label: string,
  marked?: Marked
): LinkAction {
  return { kind: 'decision', decision, label, marked };
}

/** Subject and object of a link, in the order the database stores them. */
function ends(outward: boolean, otherId: string): [string, string] {
  return outward ? [props.placeId, otherId] : [otherId, props.placeId];
}

/**
 * The buttons under a card. A proposed link gets the decisions, with those
 * about the place on the card for an overlap between two conservation areas. A
 * reviewed derived link can go back to review.
 */
function actionsOf(link: PlaceLink): LinkAction[] {
  if (link.status === 'proposed') {
    const same =
      link.typeId === 'overlaps' &&
      props.placeTypeId === CONSERVATION_AREA &&
      link.otherTypeId === CONSERVATION_AREA;
    const notRelated = decisionButton('not_related', 'Not related');
    if (!same) return [decisionButton('keep', 'Keep link'), notRelated];
    const other = otherNameOf(link);
    const here = props.placeName;
    return [
      decisionButton('keep', 'Keep both as they are'),
      ...(link.ownRole === 'management_unit'
        ? [
            decisionButton(
              'additional_designation',
              `Make ${other} an additional designation of ${here}`,
              [RELATED, ' is an additional designation of ', OPEN]
            ),
            decisionButton('replaced', `Hide ${other}: replaced by ${here}`, [
              RELATED,
              ' is replaced by ',
              OPEN,
              ', hide it',
            ]),
          ]
        : []),
      notRelated,
    ];
  }
  const actions: LinkAction[] = ACTIONS[link.status].map(action => ({
    kind: 'status',
    ...action,
  }));
  if (link.status !== 'retired' && link.origin === 'derived')
    actions.push(BACK_TO_REVIEW);
  return actions;
}

/** Whether a button is the main one: the one that keeps the link. */
function isMain(action: LinkAction): boolean {
  return action.kind === 'status'
    ? action.status === 'confirmed'
    : action.decision === 'keep';
}

/** A key for a button. */
function keyOf(action: LinkAction): string {
  return action.kind === 'status' ? action.status : action.decision;
}

/** Run one button, then read the links again. */
async function act(link: PlaceLink, action: LinkAction) {
  if (action.kind === 'status') await review(link, action.status);
  else await decide(link, action.decision);
}

/** Show why a change failed under its link. */
function fail(link: PlaceLink, message: string) {
  linkError.value = { id: link.id, message };
}

/**
 * The links changed: read them again, and tell the list and the map.
 * @param areas - An area was hidden, shown, or given another role.
 */
async function changed(areas: boolean) {
  await load();
  emit('changed');
  placesStore.adminListVersion += 1;
  if (!areas) return;
  void placesStore.loadWithdrawn();
  void placesStore.loadDesignations();
}

/** Confirm, reject, or retire one link, then read the links again. */
async function review(link: PlaceLink, next: LinkStatus) {
  busyId.value = link.id;
  linkError.value = null;
  const [subject, object] = ends(link.outward, link.otherId);
  const result = await setPlaceRelationship(subject, link.typeId, object, next);
  busyId.value = null;
  if (result.status !== 'ok') {
    fail(
      link,
      result.status === 'error'
        ? result.message
        : 'The place store is not configured.'
    );
    return;
  }
  await changed(false);
}

/**
 * Keep a proposed link, mark it not related, hide the place on the card or
 * make it an additional designation, or put a reviewed link back to review.
 */
async function decide(link: PlaceLink, decision: OverlapDecision) {
  busyId.value = link.id;
  linkError.value = null;
  const message = await reviewOverlap(
    link.id,
    decision,
    ABOUT_CARD.includes(decision) ? link.otherId : null
  );
  busyId.value = null;
  if (message) {
    fail(link, message);
    return;
  }
  await changed(decision === 'undo' || ABOUT_CARD.includes(decision));
}

/** Search for places a short while after typing stops. */
function onSearch(text: string) {
  query.value = text;
  if (chosen.value && text !== chosen.value.name) chosen.value = null;
  clearTimeout(searchTimer);
  searchAbort?.abort();
  if (!text.trim()) {
    results.value = [];
    searching.value = false;
    return;
  }
  searching.value = true;
  searchTimer = setTimeout(async () => {
    const abort = new AbortController();
    searchAbort = abort;
    const read = await searchPlaces(text, abort.signal);
    if (abort.signal.aborted) return;
    searching.value = false;
    results.value =
      read.status === 'ok'
        ? read.places.filter(item => item.id !== props.placeId)
        : [];
  }, SEARCH_DELAY_MS);
}

/** A search result was chosen. */
function onChoose(value: unknown) {
  const item = value as PlaceSummary | null;
  chosen.value = item;
  if (item) query.value = item.name;
}

/** Empty the add form and cancel a search in flight. */
function resetForm() {
  clearTimeout(searchTimer);
  searchAbort?.abort();
  query.value = '';
  results.value = [];
  searching.value = false;
  chosen.value = null;
  addError.value = '';
}

/** Store the chosen link as confirmed, then close the dialog. */
async function add() {
  const other = chosen.value;
  const picked = choice.value;
  if (!other || !picked) return;
  adding.value = true;
  addError.value = '';
  const [subject, object] = ends(picked.outward, other.id);
  const result = await setPlaceRelationship(
    subject,
    picked.typeId,
    object,
    'confirmed'
  );
  if (result.status !== 'ok') {
    adding.value = false;
    addError.value =
      result.status === 'error'
        ? result.message
        : 'The place store is not configured.';
    return;
  }
  // An additional designation is the confirmed overlap and the role, in one step.
  const refused = picked.designation
    ? await setAreaRole(
        picked.designation === 'open' ? props.placeId : other.id,
        'additional_designation'
      )
    : null;
  adding.value = false;
  if (picked.designation && !refused) roleChanged();
  if (refused) addError.value = `The link is saved, but ${refused}`;
  else addOpen.value = false;
  await load();
  emit('changed');
}

/** Another link type may not take the chosen place. */
watch(choiceIndex, () => {
  if (chosen.value && !offered.value.includes(chosen.value)) {
    chosen.value = null;
    query.value = '';
  }
});

/** Closing the dialog empties the form. */
watch(addOpen, open => {
  if (!open) resetForm();
});

onBeforeUnmount(() => {
  clearTimeout(searchTimer);
  searchAbort?.abort();
});
</script>

<template>
  <div class="links">
    <div class="links-bar">
      <div v-if="placeStatus?.areaRole" class="links-role">
        <p class="links-role-note">
          {{
            placeStatus.areaRole === 'additional_designation'
              ? 'Additional designation: on its unit’s profile and in search, not on the default map.'
              : 'Management unit.'
          }}
        </p>
        <Button
          v-if="roleButton"
          type="button"
          size="sm"
          variant="outline"
          :disabled="roleBusy"
          @click="changeRole"
        >
          {{
            placeStatus.areaRole === 'additional_designation'
              ? 'Make it a management unit'
              : 'Make it an additional designation'
          }}
        </Button>
        <p v-if="roleError" class="links-note is-error" role="alert">
          {{ roleError }}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        class="links-open"
        @click="addOpen = true"
      >
        Add
        <Plus :size="14" :stroke-width="2.25" aria-hidden="true" />
      </Button>
      <EditDialog
        v-model:open="addOpen"
        title="Add a link"
        description="Choose how this place relates to another place, then find that place by name."
        submit-label="Add"
        :submit-disabled="!chosen"
        :busy="adding"
        :error="addError"
        @submit="add"
      >
        <label class="links-field" for="link-type">
          <span class="links-label">This place</span>
          <select
            id="link-type"
            v-model.number="choiceIndex"
            class="links-input"
          >
            <option
              v-for="(item, index) in choices"
              :key="item.label"
              :value="index"
            >
              {{ item.label }}
            </option>
          </select>
        </label>
        <div class="links-field">
          <span id="link-place-label" class="links-label">Place</span>
          <ComboboxRoot
            :model-value="chosen"
            by="id"
            ignore-filter
            :open="query.trim().length > 0 && !chosen"
            @update:model-value="onChoose"
          >
            <ComboboxAnchor>
              <ComboboxInput
                id="link-place"
                aria-labelledby="link-place-label"
                :model-value="query"
                class="links-input"
                placeholder="Search by name"
                :display-value="() => query"
                @update:model-value="onSearch"
              />
            </ComboboxAnchor>
            <ComboboxContent
              class="suggest-list nw"
              position="popper"
              :side-offset="4"
            >
              <ComboboxViewport>
                <ComboboxEmpty class="suggest-item">
                  {{ searching ? 'Searching.' : 'No place matches.' }}
                </ComboboxEmpty>
                <ComboboxItem
                  v-for="item in offered"
                  :key="item.id"
                  :value="item"
                  class="suggest-item"
                >
                  <span class="links-result-name">{{ item.name }}</span>
                  <span class="links-result-type">
                    {{ placeTypeLabel(item.place_type_id ?? null) }}
                  </span>
                </ComboboxItem>
              </ComboboxViewport>
            </ComboboxContent>
          </ComboboxRoot>
        </div>
        <p v-if="readOut" class="links-readout" data-readout>
          <PlaceMark end="open" :name="placeName" />
          <span>{{ placeName }}</span>
          <span>{{ readOut.verb }}</span>
          <PlaceMark end="related" :name="readOut.other" />
          <span>{{ readOut.other }}</span>
        </p>
      </EditDialog>
    </div>

    <p v-if="status === 'loading'" class="place-note">Loading links.</p>
    <p v-else-if="status === 'error'" class="place-note">
      The links could not be loaded.
    </p>
    <p v-else-if="links.length === 0" class="place-note">No links yet.</p>
    <section
      v-for="group in grouped"
      v-else
      :key="group.key"
      class="links-group"
      :aria-label="group.label"
      :data-status="group.status"
    >
      <p class="map-section links-heading">
        {{ group.label }}
        <span class="links-count">
          {{ group.links.length.toLocaleString('en-GB') }}
        </span>
      </p>
      <ul class="links-list">
        <li
          v-for="link in group.links.slice(0, shownIn(group.key))"
          :key="link.id"
          class="links-item"
          :data-link="link.id"
        >
          <PlaceCard
            v-if="link.otherName"
            :name="link.otherName"
            :iso3="link.otherIso3"
            :area-km2="link.otherAreaKm2"
            :place-type-id="link.otherTypeId"
            :designation="
              isDesignationGroup(group) ? link.otherDesignation : null
            "
            :photo="mainPhotoOf(link.otherId)"
            related
            @click="emit('open', link.otherId)"
            @highlight="on => emit('highlight', link.otherId, on)"
          />
          <p v-else class="links-name">{{ link.otherId }}</p>
          <p
            v-for="(line, row) in sharesOf(link)"
            :key="row"
            class="links-share"
          >
            <template v-for="(part, at) in line" :key="at">
              <template v-if="typeof part === 'string'">{{ part }}</template>
              <PlaceMark
                v-else
                :end="part.mark"
                :name="nameOf(part.mark, link)"
              />
            </template>
          </p>
          <p class="links-note">{{ noteOf(link, group) }}</p>
          <p
            v-if="linkError?.id === link.id"
            class="links-note is-error"
            role="alert"
          >
            {{ linkError.message }}
          </p>
          <!-- A decision names both places, so its button wraps. -->
          <div v-if="actionsOf(link).length" class="links-actions">
            <Button
              v-for="action in actionsOf(link)"
              :key="keyOf(action)"
              type="button"
              size="sm"
              class="links-action nw:h-auto nw:min-h-8 nw:max-w-full nw:shrink nw:py-1.5 nw:text-left nw:whitespace-normal"
              :variant="isMain(action) ? 'default' : 'outline'"
              :aria-label="action.label"
              :title="action.label"
              :disabled="busyId === link.id"
              @click="act(link, action)"
            >
              <template v-if="action.kind === 'decision' && action.marked">
                <span class="links-marked" aria-hidden="true">
                  <template v-for="(part, at) in action.marked" :key="at">
                    <template v-if="typeof part === 'string'">
                      {{ part }}
                    </template>
                    <PlaceMark
                      v-else
                      :end="part.mark"
                      :name="nameOf(part.mark, link)"
                    />
                  </template>
                </span>
              </template>
              <template v-else>{{ action.label }}</template>
            </Button>
          </div>
        </li>
        <li v-if="shownIn(group.key) < group.links.length">
          <button
            type="button"
            class="links-more map-control"
            @click="shown[group.key] = shownIn(group.key) + LINK_STEP"
          >
            Show
            {{ Math.min(LINK_STEP, group.links.length - shownIn(group.key)) }}
            more
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.links {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.links-bar {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
}

/* The area's role, left of Add. */
.links-role {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.links-role-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted-foreground);
}

/* The chosen link, read out with the marks. */
.links-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
}

.links-open {
  gap: 4px;
}

.links-heading {
  margin: 0;
}

.links-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.links-label {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted-foreground);
}

.links-input {
  width: 100%;
  height: 36px;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font: inherit;
  font-size: 14px;
}

.links-input:focus-visible {
  outline: 2px solid var(--foreground, #24312c);
  outline-offset: 2px;
}

.links-result-name {
  display: block;
}

.links-result-type {
  display: block;
  font-size: 12px;
  color: var(--muted-foreground);
}

.links-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.links-heading {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.links-count {
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.links-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.links-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.links-name {
  margin: 0;
  font-size: 14px;
  color: var(--muted-foreground);
  overflow-wrap: anywhere;
}

.links-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--muted-foreground);
  overflow-wrap: anywhere;
}

.links-share {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.links-note.is-error {
  color: var(--destructive, #b42318);
}

.links-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.links-more {
  width: 100%;
  cursor: pointer;
}
</style>
