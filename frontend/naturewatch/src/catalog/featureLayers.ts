import type {
  LayerSpecification,
  ExpressionSpecification,
  Map as MapboxMap,
  PointLike,
} from 'mapbox-gl';
import type { CatalogFeatures } from './types';

/**
 * Map layers drawn from a catalog layer's vector features, by id suffix.
 * Dots run to pointMaxZoom. Fills and points are the shapes after it, with no outline.
 */
const PARTS = ['dots', 'fill', 'points'] as const;
type Part = (typeof PARTS)[number];

/** The parts a click opens a card on. */
const CLICKABLE: Part[] = ['fill', 'points'];

/** Fill opacity at full layer opacity, so the basemap shows through a site. */
const FILL_OPACITY = 0.45;

/** A click counts this many pixels from a site, so a small point is easy to hit. */
const HIT_SLOP = 6;

/** Source id of a layer's features for a year. */
export function featureSourceId(base: string): string {
  return `${base}-features`;
}

/** Map layer id of one part. */
function partId(base: string, part: Part): string {
  return `${base}-features-${part}`;
}

/** Every map layer id a layer's features can use, drawn or not. */
export function featureMapIds(base: string): string[] {
  return PARTS.map(part => partId(base, part));
}

/** Colour of a group on the current basemap. */
function groupColor(
  group: CatalogFeatures['groups'][number],
  satellite: boolean
): string {
  return satellite && group.colorSatellite ? group.colorSatellite : group.color;
}

/** The colour of a feature's own group. */
export function groupColorExpression(
  features: CatalogFeatures,
  satellite: boolean
): ExpressionSpecification {
  return [
    'match',
    ['get', features.groupProperty],
    ...features.groups.flatMap(group => [
      group.id,
      groupColor(group, satellite),
    ]),
    groupColor(features.groups[features.groups.length - 1], satellite),
  ] as ExpressionSpecification;
}

/** Whether a dot holds any feature of a group: a merged dot carries w_<group> for each. */
function holds(groupId: string): ExpressionSpecification {
  return ['>', ['coalesce', ['get', `w_${groupId}`], 0], 0];
}

/** The groups that are on, in catalog order. */
function shownGroups(features: CatalogFeatures, off: string[]) {
  return features.groups.filter(group => !off.includes(group.id));
}

/**
 * The colour of a dot. A merged dot carries w_<group> for every group among
 * its features and takes the first of them in catalog order that is on.
 * @param features - The catalog features.
 * @param satellite - Whether the satellite basemap is on.
 * @param off - Group ids turned off in the filter.
 */
export function dotColorExpression(
  features: CatalogFeatures,
  satellite: boolean,
  off: string[] = []
): ExpressionSpecification {
  return [
    'case',
    ...shownGroups(features, off).flatMap(group => [
      holds(group.id),
      groupColor(group, satellite),
    ]),
    groupColorExpression(features, satellite),
  ] as ExpressionSpecification;
}

const IS_POINT: ExpressionSpecification = ['==', ['geometry-type'], 'Point'];

/**
 * Map filters that hide the groups turned off. A dot stays while it holds any
 * group that is on; a shape shows only when its own group is on.
 * @param features - The catalog features.
 * @param off - Group ids turned off in the filter.
 */
export function featureFilters(
  features: CatalogFeatures,
  off: string[] = []
): {
  dots: ExpressionSpecification;
  fills: ExpressionSpecification;
  points: ExpressionSpecification;
} {
  const shown = shownGroups(features, off).map(group => group.id);
  const inShown: ExpressionSpecification = [
    'in',
    ['get', features.groupProperty],
    ['literal', shown],
  ];
  const notPoint: ExpressionSpecification = ['!', IS_POINT];
  return {
    dots: off.length
      ? ['all', IS_POINT, ['any', ...shown.map(holds)]]
      : IS_POINT,
    fills: off.length ? ['all', notPoint, inShown] : notPoint,
    points: off.length ? ['all', IS_POINT, inShown] : IS_POINT,
  };
}

/** One filter toggle: the groups that share a colour, so the map cannot tell them apart. */
export interface FeatureFilterOption {
  label: string;
  color: string;
  ids: string[];
}

/**
 * The filter toggles of a layer's features, one per colour, in catalog order.
 * Groups that share a colour are one toggle, labelled together with their
 * plural labels where set, such as "Other, storage and substations".
 * @param features - The catalog features.
 */
export function featureFilterOptions(
  features: CatalogFeatures
): FeatureFilterOption[] {
  const byColor = new Map<string, CatalogFeatures['groups']>();
  features.groups.forEach(group => {
    byColor.set(group.color, [...(byColor.get(group.color) ?? []), group]);
  });
  return [...byColor.entries()].map(([color, groups]) => {
    const named = (group: CatalogFeatures['groups'][number]) =>
      groups.length > 1 ? (group.pluralLabel ?? group.label) : group.label;
    const labels = groups.map((group, index) =>
      index === 0 ? named(group) : named(group).toLowerCase()
    );
    const label =
      labels.length > 1
        ? `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
        : labels[0];
    return { label, color, ids: groups.map(group => group.id) };
  });
}

/** Paint properties that carry the layer opacity, from 0 to 1, for one part. */
function opacityPaint(part: Part, opacity: number): Record<string, number> {
  if (part === 'fill') return { 'fill-opacity': opacity * FILL_OPACITY };
  return { 'circle-opacity': opacity };
}

/**
 * Opacity paint for a feature map layer id, or null when the id is not one.
 * @param id - Map layer id.
 * @param opacity - Layer opacity, 0 to 1.
 */
export function featureOpacityPaint(
  id: string,
  opacity: number
): Record<string, number> | null {
  const part = PARTS.find(entry => id.endsWith(`-features-${entry}`));
  return part ? opacityPaint(part, opacity) : null;
}

/**
 * Mapbox layers for a catalog layer's features.
 * @param base - Map id of the catalog layer for the year.
 * @param features - The catalog features.
 * @param satellite - Whether the satellite basemap is on.
 * @param opacity - Layer opacity, 0 to 1.
 */
export function featureLayerSpecs(
  base: string,
  features: CatalogFeatures,
  satellite: boolean,
  opacity: number,
  off: string[] = []
): LayerSpecification[] {
  const source = featureSourceId(base);
  const shapesFrom = features.pointMaxZoom + 1;
  const color = groupColorExpression(features, satellite);
  const filters = featureFilters(features, off);
  const common = { source, 'source-layer': features.sourceLayer };
  return [
    {
      ...common,
      id: partId(base, 'dots'),
      type: 'circle',
      maxzoom: shapesFrom,
      filter: filters.dots,
      paint: {
        'circle-color': dotColorExpression(features, satellite, off),
        'circle-radius': 2,
        'circle-stroke-width': 0,
        ...opacityPaint('dots', opacity),
      },
    },
    {
      ...common,
      id: partId(base, 'fill'),
      type: 'fill',
      minzoom: shapesFrom,
      filter: filters.fills,
      paint: { 'fill-color': color, ...opacityPaint('fill', opacity) },
    },
    {
      ...common,
      id: partId(base, 'points'),
      type: 'circle',
      minzoom: shapesFrom,
      filter: filters.points,
      paint: {
        'circle-color': color,
        // Grows with zoom, so a turbine or point site is easy to see and click.
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['zoom'],
          shapesFrom,
          4,
          14,
          7,
        ],
        'circle-stroke-width': 0,
        ...opacityPaint('points', opacity),
      },
    },
  ] as LayerSpecification[];
}

/** A clicked feature: the catalog layer it belongs to and its properties. */
export interface FeatureHit {
  base: string;
  properties: Record<string, unknown>;
}

/**
 * Apply a changed filter to a layer's drawn features.
 * @param map - The map.
 * @param base - Map id of the catalog layer for the year.
 * @param features - The catalog features.
 * @param satellite - Whether the satellite basemap is on.
 * @param off - Group ids turned off in the filter.
 */
export function applyFeatureFilter(
  map: MapboxMap,
  base: string,
  features: CatalogFeatures,
  satellite: boolean,
  off: string[]
) {
  const filters = featureFilters(features, off);
  const dots = partId(base, 'dots');
  if (map.getLayer(dots)) {
    map.setFilter(dots, filters.dots);
    map.setPaintProperty(
      dots,
      'circle-color',
      dotColorExpression(features, satellite, off)
    );
  }
  const fill = partId(base, 'fill');
  if (map.getLayer(fill)) map.setFilter(fill, filters.fills);
  const points = partId(base, 'points');
  if (map.getLayer(points)) map.setFilter(points, filters.points);
}

/**
 * The clickable feature drawn at or near a point, from any catalog layer.
 * A click a few pixels off a small point still finds it.
 * @param map - The map.
 * @param point - The point, in pixels.
 */
export function featureAt(map: MapboxMap, point: PointLike): FeatureHit | null {
  const suffixes = CLICKABLE.map(part => `-features-${part}`);
  const layers = (map.getStyle()?.layers ?? [])
    .map(layer => layer.id)
    .filter(id => suffixes.some(suffix => id.endsWith(suffix)));
  if (!layers.length) return null;
  const [x, y] = Array.isArray(point) ? point : [point.x, point.y];
  const hit =
    map.queryRenderedFeatures([x, y], { layers })[0] ??
    map.queryRenderedFeatures(
      [
        [x - HIT_SLOP, y - HIT_SLOP],
        [x + HIT_SLOP, y + HIT_SLOP],
      ],
      { layers }
    )[0];
  if (!hit?.layer) return null;
  return {
    base: hit.layer.id.replace(/-features-[a-z]+$/, ''),
    properties: { ...(hit.properties ?? {}) },
  };
}

/** One filled row of a feature card. */
export interface FeatureCardRow {
  label: string;
  value: string;
}

/** What a feature card shows. */
export interface FeatureCardContent {
  title: string;
  rows: FeatureCardRow[];
  osmUrl: string | null;
}

/** A property as text, or null when it holds nothing. */
function text(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const shown = String(value).trim();
  return shown ? shown : null;
}

/** Square metres as hectares, with fewer decimals as the area grows. */
export function formatArea(m2: number): string {
  const ha = m2 / 10000;
  const digits = ha < 1 ? 2 : ha < 10 ? 1 : 0;
  return `${ha.toLocaleString('en', { maximumFractionDigits: digits })} ha`;
}

/**
 * The OpenStreetMap page of an id such as w123.
 * @param id - n, w or r followed by the number.
 */
export function osmUrl(id: unknown): string | null {
  const match = /^([nwr])(\d+)$/.exec(text(id) ?? '');
  if (!match) return null;
  const kind = { n: 'node', w: 'way', r: 'relation' }[match[1]];
  return `https://www.openstreetmap.org/${kind}/${match[2]}`;
}

/**
 * The title, rows and link of a feature card. A row without a value, or one
 * that repeats the title or an earlier row, is left out.
 * @param features - The catalog features.
 * @param properties - The clicked feature's properties.
 */
export function featureCard(
  features: CatalogFeatures,
  properties: Record<string, unknown>
): FeatureCardContent {
  const group = features.groups.find(
    entry => entry.id === properties[features.groupProperty]
  );
  const title =
    text(properties[features.card.title]) ?? group?.label ?? 'Unnamed site';
  const rows: FeatureCardRow[] = [];
  features.card.rows.forEach(row => {
    const raw = properties[row.property];
    let value: string | null;
    if (row.format === 'group') value = group?.label ?? text(raw);
    else if (row.format === 'area') {
      const m2 = Number(raw);
      value = raw !== null && raw !== '' && m2 > 0 ? formatArea(m2) : null;
    } else value = text(raw);
    // A value that only repeats the title or an earlier row, such as source
    // "solar" after the group Solar, is left out.
    const repeats = [title, ...rows.map(shown => shown.value)].some(
      shown => shown.toLowerCase() === value?.toLowerCase()
    );
    if (value && !repeats) rows.push({ label: row.label, value });
  });
  return {
    title,
    rows,
    osmUrl: features.card.osmId
      ? osmUrl(properties[features.card.osmId])
      : null,
  };
}
