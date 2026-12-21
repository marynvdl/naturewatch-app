import type {
  LayerSpecification,
  ExpressionSpecification,
  FilterSpecification,
  Map as MapboxMap,
  PointLike,
  GeoJSONFeature,
} from 'mapbox-gl';
import type { CatalogFeatureRow, CatalogFeatures } from './types';

/**
 * Map layers drawn from one part of a catalog layer's vector features, by id
 * suffix. Dots run to pointMaxZoom. Fills, lines and points are the shapes
 * after it, with no outline. Lines are drawn only for a part with lineWidth.
 */
const PARTS = ['dots', 'fill', 'line', 'points'] as const;
type Part = (typeof PARTS)[number];

/** The parts a click opens a card on. */
const CLICKABLE: Part[] = ['fill', 'line', 'points'];

/** Id suffix of the outline drawn over a hovered feature of a map layer. */
const MARK = 'mark';

/** Outline colour of a hovered feature: charcoal, or white over imagery. */
const MARK_COLOR = { monochrome: '#1f1f1f', satellite: '#ffffff' };

/** A filter that keeps nothing, so a mark layer draws nothing until a feature is hovered. */
const NO_FEATURE: FilterSpecification = ['literal', false];

/** Dot radius in px, unless a part sets its own. */
const DOT_RADIUS = 2;

/** Fill opacity at full layer opacity, so the basemap shows through a site. */
const FILL_OPACITY = 0.45;

/** Outline width in px of a proposed point, drawn as a ring. */
const RING_WIDTH = 1.5;

/** A click counts this many pixels from a feature, so a small point is easy to hit. */
const HIT_SLOP = 6;

/** Below this zoom, a part whose cards open there has a short reach, so a place between its dots stays easy to click. */
const NEAR_ZOOM = 10;
const DOT_HIT_SLOP = 3;

/** A color, or an expression that picks one per feature. */
type Color = string | ExpressionSpecification;

/**
 * Map id of a catalog layer for a timeline year, the start of its source and
 * map layer ids. A vector layer reads the same tiles in every year, so its id
 * has no year: a year change moves its filters and the map keeps drawing it.
 * @param layer - The layer.
 * @param layer.title - Its title.
 * @param layer.type - Its tile type.
 * @param year - The timeline year.
 */
export function layerBase(
  layer: { title: string; type?: string },
  year: number
): string {
  return layer.type === 'vector' ? layer.title : layer.title + year;
}

/** The prefix of every map layer and source drawn from a layer's features. */
function prefix(base: string): string {
  return `${base}-features`;
}

/**
 * Source id of a part. Parts with the same archive share a source, named
 * after the first part that reads it.
 * @param base - Map id of the catalog layer for the year.
 * @param parts - The layer's parts.
 * @param part - The part.
 */
export function featureSourceId(
  base: string,
  parts: CatalogFeatures[],
  part: CatalogFeatures
): string {
  const first = parts.find(entry => entry.url === part.url) ?? part;
  return parts.indexOf(first) === 0
    ? prefix(base)
    : `${prefix(base)}-${first.sourceLayer}`;
}

/** One vector source to add for a layer's features. */
export interface FeatureSource {
  id: string;
  url: string;
  minzoom: number;
  maxzoom: number;
}

/**
 * The vector sources a layer's parts read, one per archive, covering the
 * zooms of every part that reads it.
 * @param base - Map id of the catalog layer for the year.
 * @param parts - The layer's parts.
 */
export function featureSources(
  base: string,
  parts: CatalogFeatures[]
): FeatureSource[] {
  const sources = new Map<string, FeatureSource>();
  parts.forEach(part => {
    const id = featureSourceId(base, parts, part);
    const known = sources.get(id);
    sources.set(id, {
      id,
      url: part.url,
      minzoom: Math.min(known?.minzoom ?? part.minzoom, part.minzoom),
      maxzoom: Math.max(known?.maxzoom ?? part.maxzoom, part.maxzoom),
    });
  });
  return [...sources.values()];
}

/** Map layer id of one drawing of a part. The first part keeps the short id. */
function partId(
  base: string,
  parts: CatalogFeatures[],
  features: CatalogFeatures,
  part: Part
): string {
  return parts.indexOf(features) <= 0
    ? `${prefix(base)}-${part}`
    : `${prefix(base)}-${features.sourceLayer}-${part}`;
}

/**
 * Every map layer id drawn from a layer's features that the map holds.
 * @param map - The map.
 * @param base - Map id of the catalog layer for the year.
 */
export function featureMapIds(map: MapboxMap, base: string): string[] {
  const start = `${prefix(base)}-`;
  return (map.getStyle()?.layers ?? [])
    .map(layer => layer.id)
    .filter(
      id =>
        id.startsWith(start) &&
        PARTS.some(
          part => id.endsWith(`-${part}`) || id.endsWith(`-${part}-${MARK}`)
        )
    );
}

/** The id of a feature's group: from its property, or the part's only group. */
function groupValue(features: CatalogFeatures): ExpressionSpecification {
  return features.groupProperty
    ? ['get', features.groupProperty]
    : ['literal', features.groups[0].id];
}

/**
 * A feature's group id.
 * @param features - The part.
 * @param properties - The feature's properties.
 */
export function featureGroup(
  features: CatalogFeatures,
  properties: Record<string, unknown>
): string {
  return features.groupProperty
    ? String(properties[features.groupProperty] ?? '')
    : features.groups[0].id;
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
): Color {
  if (!features.groupProperty) return groupColor(features.groups[0], satellite);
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
 * A dot without weights takes its own group's colour.
 * @param features - The part.
 * @param satellite - Whether the satellite basemap is on.
 * @param off - Group ids turned off in the filter.
 */
export function dotColorExpression(
  features: CatalogFeatures,
  satellite: boolean,
  off: string[] = []
): Color {
  if (!features.groupProperty) return groupColor(features.groups[0], satellite);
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
const IS_LINE: ExpressionSpecification = [
  '==',
  ['geometry-type'],
  'LineString',
];
const IS_POLYGON: ExpressionSpecification = [
  '==',
  ['geometry-type'],
  'Polygon',
];

/** The map filters of one part. */
export interface FeatureFilters {
  dots: FilterSpecification;
  fills: FilterSpecification;
  lines: FilterSpecification;
  points: FilterSpecification;
}

/** The year of each dam with an approved year edit, by dam_id. It beats the year in the tiles. */
export type EditedYears = Record<string, number>;

/**
 * The features of a part dated at most the year, and those without a year.
 * Null when the part has no yearProperty or no year is given.
 * @param features - The part.
 * @param year - The timeline year.
 * @param edited - Edited dam years, for a part whose cards are dams.
 */
export function yearFilter(
  features: CatalogFeatures,
  year?: number,
  edited: EditedYears = {}
): ExpressionSpecification | null {
  const property = features.yearProperty;
  if (!property || year === undefined) return null;
  const edits = features.card.record === 'dams' ? Object.entries(edited) : [];
  if (edits.length) {
    // An undated feature counts as year 0, so it shows in every year.
    return [
      '<=',
      [
        'match',
        ['get', 'dam_id'],
        ...edits.flat(),
        ['to-number', ['coalesce', ['get', property], 0]],
      ],
      year,
    ] as ExpressionSpecification;
  }
  return [
    'any',
    ['!', ['has', property]],
    ['<=', ['to-number', ['get', property]], year],
  ];
}

/**
 * Map filters that hide the groups turned off. A dot stays while it holds any
 * group that is on, or while its own group is on; a shape shows only when its
 * own group is on. A part with yearProperty also hides what is dated after the year.
 * @param features - The part.
 * @param off - Group ids turned off in the filter.
 * @param year - The timeline year.
 * @param edited - Edited dam years.
 */
export function featureFilters(
  features: CatalogFeatures,
  off: string[] = [],
  year?: number,
  edited: EditedYears = {}
): FeatureFilters {
  const shown = shownGroups(features, off).map(group => group.id);
  const hiding = shown.length < features.groups.length;
  const inShown: ExpressionSpecification = [
    'in',
    groupValue(features),
    ['literal', shown],
  ];
  // Without lines, anything that is not a point is a fill, as Energy always drew it.
  const fill: ExpressionSpecification = features.lineWidth
    ? IS_POLYGON
    : ['!', IS_POINT];
  const dated = yearFilter(features, year, edited);
  const keep = (shape: ExpressionSpecification): FilterSpecification => {
    const clauses = [
      shape,
      ...(hiding ? [inShown] : []),
      ...(dated ? [dated] : []),
    ];
    return clauses.length > 1 ? ['all', ...clauses] : shape;
  };
  const dots: ExpressionSpecification[] = [
    IS_POINT,
    ...(hiding
      ? [['any', ...shown.map(holds), inShown] as ExpressionSpecification]
      : []),
    ...(dated ? [dated] : []),
  ];
  return {
    dots: dots.length > 1 ? ['all', ...dots] : IS_POINT,
    fills: keep(fill),
    lines: keep(IS_LINE),
    points: keep(IS_POINT),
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
 * plural labels where set, such as "Other, storage and substations", or with
 * the toggleLabel they share, such as "Facilities". A part with toggleEach has
 * one toggle per group.
 * @param parts - The layer's parts.
 */
export function featureFilterOptions(
  parts: CatalogFeatures[]
): FeatureFilterOption[] {
  const byColor = new Map<string, CatalogFeatures['groups']>();
  parts.forEach(part =>
    part.groups.forEach(group => {
      // A part told apart by shape keeps a toggle per group, whatever its colour.
      const key = part.toggleEach
        ? `${part.sourceLayer}:${group.id}`
        : `${group.color}:${group.toggleLabel ?? ''}`;
      byColor.set(key, [...(byColor.get(key) ?? []), group]);
    })
  );
  return [...byColor.values()].map(groups => {
    const color = groups[0].color;
    const shared = groups[0].toggleLabel;
    if (shared) return { label: shared, color, ids: groups.map(g => g.id) };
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

/** A paint value: a number, or an expression that picks one per feature. */
type PaintValue = number | ExpressionSpecification;

/** Whether a feature is proposed: the part's proposedProperty is set on it. */
function proposed(features: CatalogFeatures): ExpressionSpecification | null {
  const property = features.proposedProperty;
  return property
    ? ['to-boolean', ['coalesce', ['get', property], false]]
    : null;
}

/**
 * Paint properties that carry the layer opacity, from 0 to 1, for one drawing.
 * The points of a part with proposedProperty draw a proposed feature as a
 * ring: no fill, and an outline at the layer opacity.
 */
function opacityPaint(
  part: Part,
  opacity: number,
  features?: CatalogFeatures
): Record<string, PaintValue> {
  if (part === 'fill') {
    return {
      'fill-opacity': opacity * (features?.fillOpacity ?? FILL_OPACITY),
    };
  }
  if (part === 'line') return { 'line-opacity': opacity };
  const ring = part === 'points' && features ? proposed(features) : null;
  if (!ring) return { 'circle-opacity': opacity };
  return {
    'circle-opacity': ['case', ring, 0, opacity],
    'circle-stroke-opacity': opacity,
  };
}

/**
 * Opacity paint for a feature map layer id, or null when the id is not one.
 * @param id - Map layer id.
 * @param opacity - Layer opacity, 0 to 1.
 * @param parts - The layer's parts, for a part's own fill opacity.
 */
export function featureOpacityPaint(
  id: string,
  opacity: number,
  parts: CatalogFeatures[] = []
): Record<string, PaintValue> | null {
  if (!id.includes('-features-')) return null;
  const part = PARTS.find(entry => id.endsWith(`-${entry}`));
  if (!part) return null;
  const owner = parts.find((entry, index) =>
    index === 0
      ? id.endsWith(`-features-${part}`)
      : id.endsWith(`-features-${entry.sourceLayer}-${part}`)
  );
  return opacityPaint(part, opacity, owner);
}

/**
 * Mapbox layers for a catalog layer's features. The first part is drawn on
 * top, so the layers come last part first.
 * @param base - Map id of the catalog layer for the year.
 * @param parts - The layer's parts.
 * @param satellite - Whether the satellite basemap is on.
 * @param opacity - Layer opacity, 0 to 1.
 * @param off - Group ids turned off in the filter.
 * @param year - The timeline year, for parts with yearProperty.
 * @param edited - Edited dam years.
 */
export function featureLayerSpecs(
  base: string,
  parts: CatalogFeatures[],
  satellite: boolean,
  opacity: number,
  off: string[] = [],
  year?: number,
  edited: EditedYears = {}
): LayerSpecification[] {
  const specs = [...parts]
    .reverse()
    .flatMap(features =>
      partLayerSpecs(
        base,
        parts,
        features,
        satellite,
        opacity,
        off,
        year,
        edited
      )
    );
  return [...specs, ...markLayerSpecs(specs, satellite)];
}

/**
 * The map layer id of the outline over a hovered feature of a map layer.
 * @param layerId - The id of a drawn fill, line, points or dots layer.
 */
export function markLayerId(layerId: string): string {
  return `${layerId}-${MARK}`;
}

/**
 * One outline layer over each clickable drawing, empty until a feature of it
 * is hovered. A fill gets a line round it, a line a wider line, and a point a
 * ring.
 * @param specs - The part layers of a catalog layer.
 * @param satellite - Whether the satellite basemap is on.
 */
function markLayerSpecs(
  specs: LayerSpecification[],
  satellite: boolean
): LayerSpecification[] {
  const color = satellite ? MARK_COLOR.satellite : MARK_COLOR.monochrome;
  return specs.flatMap((spec): Record<string, unknown>[] => {
    if (!('source' in spec)) return [];
    const zooms = {
      ...(spec.minzoom !== undefined ? { minzoom: spec.minzoom } : {}),
      ...(spec.maxzoom !== undefined ? { maxzoom: spec.maxzoom } : {}),
    };
    const common = {
      ...zooms,
      id: markLayerId(spec.id),
      source: spec.source,
      'source-layer': spec['source-layer'],
      filter: NO_FEATURE,
    };
    if (spec.type === 'fill') {
      return [
        {
          ...common,
          type: 'line',
          paint: { 'line-color': color, 'line-width': 2 },
        },
      ];
    }
    if (spec.type === 'line') {
      return [
        {
          ...common,
          type: 'line',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': color, 'line-width': 4, 'line-opacity': 0.7 },
        },
      ];
    }
    if (spec.type === 'circle') {
      return [
        {
          ...common,
          type: 'circle',
          paint: {
            'circle-radius': 8,
            'circle-color': 'rgba(0, 0, 0, 0)',
            'circle-stroke-width': 2,
            'circle-stroke-color': color,
          },
        },
      ];
    }
    return [];
  }) as unknown as LayerSpecification[];
}

/**
 * Outline one feature of a drawn layer, or none. The tiles carry no feature
 * ids, so the filter keeps the features with all of the hovered one's
 * properties.
 * @param map - The map.
 * @param hit - The feature, or null to clear every outline.
 */
export function markFeature(map: MapboxMap, hit: FeatureHit | null) {
  const marks = (map.getStyle()?.layers ?? [])
    .map(layer => layer.id)
    .filter(id => id.includes('-features-') && id.endsWith(`-${MARK}`));
  const target = hit?.layerId ? markLayerId(hit.layerId) : null;
  marks.forEach(id =>
    map.setFilter(
      id,
      id === target && hit ? sameFeature(hit.properties) : NO_FEATURE
    )
  );
}

/** A filter that keeps the features whose properties are these. */
export function sameFeature(
  properties: Record<string, unknown>
): FilterSpecification {
  const tests = Object.entries(properties)
    .filter(([, value]) =>
      ['string', 'number', 'boolean'].includes(typeof value)
    )
    .map(([key, value]) => ['==', ['get', key], value]);
  return tests.length ? (['all', ...tests] as FilterSpecification) : NO_FEATURE;
}

/** Line dashes of a part with proposedProperty: a proposed line is dashed. */
function dashPaint(features: CatalogFeatures): Record<string, unknown> {
  const dashed = proposed(features);
  if (!dashed) return {};
  return {
    'line-dasharray': [
      'case',
      dashed,
      ['literal', [2, 2]],
      ['literal', [1, 0]],
    ],
  };
}

/** Point outline: none, or a ring in the group colour on a proposed point. */
function ringPaint(
  features: CatalogFeatures,
  color: Color
): Record<string, unknown> {
  const ring = proposed(features);
  if (!ring) return { 'circle-stroke-width': 0 };
  return {
    'circle-stroke-width': ['case', ring, RING_WIDTH, 0],
    'circle-stroke-color': color,
  };
}

/** The Mapbox layers of one part. */
function partLayerSpecs(
  base: string,
  parts: CatalogFeatures[],
  features: CatalogFeatures,
  satellite: boolean,
  opacity: number,
  off: string[],
  year?: number,
  edited: EditedYears = {}
): LayerSpecification[] {
  const source = featureSourceId(base, parts, features);
  const dotted = features.pointMaxZoom !== undefined;
  const shapesFrom = dotted ? features.pointMaxZoom! + 1 : undefined;
  const fromShapes = shapesFrom === undefined ? {} : { minzoom: shapesFrom };
  const color = groupColorExpression(features, satellite);
  const filters = featureFilters(features, off, year, edited);
  const common = {
    source,
    'source-layer': features.sourceLayer,
    ...(cardMinZoom(features) < NEAR_ZOOM
      ? { metadata: { cardsZoomedOut: true } satisfies ClickMetadata }
      : {}),
  };
  const id = (part: Part) => partId(base, parts, features, part);
  const specs: Record<string, unknown>[] = [];
  if (dotted) {
    specs.push({
      ...common,
      id: id('dots'),
      type: 'circle',
      maxzoom: shapesFrom,
      filter: filters.dots,
      paint: {
        'circle-color': dotColorExpression(features, satellite, off),
        'circle-radius': features.dotRadius ?? DOT_RADIUS,
        'circle-stroke-width': 0,
        ...opacityPaint('dots', opacity),
      },
    });
  }
  specs.push({
    ...common,
    ...fromShapes,
    id: id('fill'),
    type: 'fill',
    filter: filters.fills,
    paint: {
      'fill-color': color,
      ...opacityPaint('fill', opacity, features),
    },
  });
  if (features.lineWidth) {
    specs.push({
      ...common,
      id: id('line'),
      type: 'line',
      filter: filters.lines,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': color,
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          ...features.lineWidth.flat(),
        ],
        ...dashPaint(features),
        ...opacityPaint('line', opacity),
      },
    });
  }
  specs.push({
    ...common,
    ...fromShapes,
    id: id('points'),
    type: 'circle',
    filter: filters.points,
    paint: {
      'circle-color': color,
      // Grows with zoom, so a turbine or point site is easy to see and click.
      // A part drawn as shapes at every zoom starts as small as a dot.
      'circle-radius': features.pointRadius
        ? ['interpolate', ['linear'], ['zoom'], ...features.pointRadius.flat()]
        : shapesFrom === undefined
          ? [
              'interpolate',
              ['linear'],
              ['zoom'],
              features.minzoom,
              features.dotRadius ?? DOT_RADIUS,
              cardMinZoom(features),
              4,
              14,
              7,
            ]
          : ['interpolate', ['linear'], ['zoom'], shapesFrom, 4, 14, 7],
      ...ringPaint(features, color),
      ...opacityPaint('points', opacity, features),
    },
  });
  return specs as unknown as LayerSpecification[];
}

/** A clicked feature: the catalog layer and source layer it belongs to, and its properties. */
export interface FeatureHit {
  base: string;
  sourceLayer: string;
  properties: Record<string, unknown>;
  /** The map layer it was drawn in. */
  layerId?: string;
}

/**
 * Apply a changed filter to a layer's drawn features.
 * @param map - The map.
 * @param base - Map id of the catalog layer for the year.
 * @param parts - The layer's parts.
 * @param satellite - Whether the satellite basemap is on.
 * @param off - Group ids turned off in the filter.
 * @param year - The timeline year, for parts with yearProperty.
 * @param edited - Edited dam years.
 */
export function applyFeatureFilter(
  map: MapboxMap,
  base: string,
  parts: CatalogFeatures[],
  satellite: boolean,
  off: string[],
  year?: number,
  edited: EditedYears = {}
) {
  parts.forEach(features => {
    const filters = featureFilters(features, off, year, edited);
    const id = (part: Part) => partId(base, parts, features, part);
    if (map.getLayer(id('dots'))) {
      map.setFilter(id('dots'), filters.dots);
      map.setPaintProperty(
        id('dots'),
        'circle-color',
        dotColorExpression(features, satellite, off)
      );
    }
    if (map.getLayer(id('fill'))) map.setFilter(id('fill'), filters.fills);
    if (map.getLayer(id('line'))) map.setFilter(id('line'), filters.lines);
    if (map.getLayer(id('points'))) {
      map.setFilter(id('points'), filters.points);
    }
  });
}

/** What a click reads from a drawn layer's metadata. */
interface ClickMetadata {
  /** The part's cards open below NEAR_ZOOM, so its dots are clickable and its reach is short there. */
  cardsZoomedOut?: boolean;
}

/** Squared distance in pixels from a click to a drawn point. Other shapes count as far. */
function distance(map: MapboxMap, x: number, y: number, hit: GeoJSONFeature) {
  if (hit.geometry.type !== 'Point') return Infinity;
  const [lng, lat] = hit.geometry.coordinates;
  const drawn = map.project([lng, lat]);
  return (drawn.x - x) ** 2 + (drawn.y - y) ** 2;
}

/**
 * The clickable feature drawn at or near a point, from any catalog layer.
 * A click a few pixels off a small point still finds it. Of several features
 * at one spot the top one wins, and among dots the nearest.
 * @param map - The map.
 * @param point - The point, in pixels.
 */
export function featureAt(map: MapboxMap, point: PointLike): FeatureHit | null {
  const drawn = (map.getStyle()?.layers ?? []).filter(layer =>
    layer.id.includes('-features-')
  );
  const zoomedOut = (layer: LayerSpecification) =>
    !!(layer.metadata as ClickMetadata | undefined)?.cardsZoomedOut;
  const clickable = drawn.filter(
    layer =>
      CLICKABLE.some(part => layer.id.endsWith(`-${part}`)) ||
      (layer.id.endsWith('-dots') && zoomedOut(layer))
  );
  if (!clickable.length) return null;
  const [x, y] = Array.isArray(point) ? point : [point.x, point.y];
  const within = (layers: LayerSpecification[], reach: number) =>
    layers.length
      ? map.queryRenderedFeatures(
          reach
            ? [
                [x - reach, y - reach],
                [x + reach, y + reach],
              ]
            : [x, y],
          { layers: layers.map(layer => layer.id) }
        )
      : [];
  const exact = within(clickable, 0)[0];
  const near =
    clickable.some(zoomedOut) && map.getZoom() < NEAR_ZOOM
      ? clickable.filter(zoomedOut)
      : [];
  let hit: GeoJSONFeature | undefined = exact;
  if (near.length && (!exact || exact.layer?.id.endsWith('-dots'))) {
    const found = within(near, DOT_HIT_SLOP);
    hit = found.reduce<GeoJSONFeature | undefined>(
      (best, next) =>
        !best || distance(map, x, y, next) < distance(map, x, y, best)
          ? next
          : best,
      undefined
    );
  }
  hit ??=
    exact ??
    within(
      clickable.filter(layer => !near.includes(layer)),
      HIT_SLOP
    )[0];
  if (!hit?.layer) return null;
  return toHit(hit);
}

/** A rendered feature as a hit. */
function toHit(feature: GeoJSONFeature): FeatureHit {
  const layerId = feature.layer?.id ?? '';
  return {
    base: layerId.replace(/-features-.*$/, ''),
    sourceLayer: feature.sourceLayer ?? '',
    properties: { ...(feature.properties ?? {}) },
    layerId,
  };
}

/**
 * Every clickable feature drawn at or a few pixels from a point, from any
 * catalog layer, top first. A feature drawn in several tiles counts once.
 * @param map - The map.
 * @param point - The point, in pixels.
 */
export function featuresAt(map: MapboxMap, point: PointLike): FeatureHit[] {
  const layers = (map.getStyle()?.layers ?? []).filter(
    layer =>
      layer.id.includes('-features-') &&
      (CLICKABLE.some(part => layer.id.endsWith(`-${part}`)) ||
        (layer.id.endsWith('-dots') &&
          !!(layer.metadata as ClickMetadata | undefined)?.cardsZoomedOut))
  );
  if (!layers.length) return [];
  const [x, y] = Array.isArray(point) ? point : [point.x, point.y];
  const found = map.queryRenderedFeatures(
    [
      [x - HIT_SLOP, y - HIT_SLOP],
      [x + HIT_SLOP, y + HIT_SLOP],
    ],
    { layers: layers.map(layer => layer.id) }
  );
  const seen = new Set<string>();
  return found.map(toHit).filter(hit => {
    const key = `${hit.base}|${hit.sourceLayer}|${JSON.stringify(hit.properties)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The part a hit belongs to.
 * @param parts - The layer's parts.
 * @param hit - The hit.
 */
export function hitPart(
  parts: CatalogFeatures[],
  hit: Pick<FeatureHit, 'sourceLayer'>
): CatalogFeatures | undefined {
  return parts.find(part => part.sourceLayer === hit.sourceLayer);
}

/**
 * The first zoom a click on the part opens a card.
 * @param features - The part.
 */
export function cardMinZoom(features: CatalogFeatures): number {
  return (
    features.cardMinZoom ??
    (features.pointMaxZoom !== undefined
      ? features.pointMaxZoom + 1
      : features.minzoom)
  );
}

/** The text of the card's link to the OpenStreetMap feature. */
export const OSM_LINK_LABEL = 'OpenStreetMap';

/** One filled row of a feature card. */
export interface FeatureCardRow {
  label: string;
  value: string;
  /** The web address the value links to. */
  url?: string;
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
 * A number with fewer decimals as it grows, and a unit after it.
 * Small numbers keep three significant digits, so 0.004 is not shown as 0.
 * @param value - The number.
 * @param unit - The unit, such as m.
 */
export function formatNumber(value: number, unit?: string): string {
  const size = Math.abs(value);
  const shown =
    size > 0 && size < 0.01
      ? value.toLocaleString('en', { maximumSignificantDigits: 3 })
      : value.toLocaleString('en', {
          maximumFractionDigits: size < 10 ? 2 : size < 100 ? 1 : 0,
        });
  return unit ? `${shown} ${unit}` : shown;
}

/**
 * A whole web address, or null when the value is not one.
 * @param value - The stored address.
 */
export function webUrl(value: unknown): string | null {
  const shown = text(value);
  if (!shown || /\s/.test(shown) || !/^https?:\/\//i.test(shown)) return null;
  return shown;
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
 * The labels of the bits set in a value, in the order of values, each label once.
 * @param raw - The stored number.
 * @param values - Label by bit value, such as 1 → Tang and Werner.
 */
export function bitLabels(
  raw: unknown,
  values: Record<string, string>
): string | null {
  const bits = Number(text(raw) ?? NaN);
  if (!Number.isInteger(bits) || bits <= 0) return null;
  const labels = [
    ...new Set(
      Object.entries(values)
        .filter(([bit]) => (bits & Number(bit)) !== 0)
        .map(([, label]) => label)
    ),
  ];
  return labels.length ? labels.join(', ') : null;
}

/** One row's value as shown, or null when it has none. */
function rowValue(
  row: CatalogFeatureRow,
  raw: unknown,
  groupLabel: string | undefined
): string | null {
  if (row.format === 'group') return groupLabel ?? text(raw);
  if (row.format === 'bits') return bitLabels(raw, row.values ?? {});
  if (row.format === 'area') {
    const m2 = Number(raw);
    return raw !== null && raw !== '' && m2 > 0 ? formatArea(m2) : null;
  }
  const shown = text(raw);
  if (shown === null) return null;
  if (row.values?.[shown]) return row.values[shown];
  if (row.unit) {
    const number = Number(shown);
    return Number.isFinite(number) ? formatNumber(number, row.unit) : shown;
  }
  return shown;
}

/**
 * The title, rows and link of a feature card. A row without a value, or one
 * that repeats the title or an earlier row, is left out.
 * @param features - The part.
 * @param properties - The clicked feature's properties.
 */
export function featureCard(
  features: CatalogFeatures,
  properties: Record<string, unknown>
): FeatureCardContent {
  const groupId = featureGroup(features, properties);
  const group = features.groups.find(entry => entry.id === groupId);
  const title =
    text(properties[features.card.title]) ?? group?.label ?? 'Unnamed site';
  const link = features.card.osmId
    ? osmUrl(properties[features.card.osmId])
    : null;
  const rows: FeatureCardRow[] = [];
  features.card.rows.forEach(row => {
    const value =
      rowValue(row, properties[row.property], group?.label) ??
      row.missing ??
      null;
    // A value that only repeats the title, an earlier row or the link, such as
    // source "solar" after the group Solar, or OpenStreetMap above its link, is left out.
    const shownAlready = [title, ...rows.map(shown => shown.value)];
    if (link) shownAlready.push(OSM_LINK_LABEL);
    const repeats = shownAlready.some(
      shown => shown.toLowerCase() === value?.toLowerCase()
    );
    if (!value || repeats) return;
    const url = row.link ? webUrl(properties[row.link]) : null;
    rows.push({ label: row.label, value, ...(url ? { url } : {}) });
  });
  return { title, rows, osmUrl: link };
}
