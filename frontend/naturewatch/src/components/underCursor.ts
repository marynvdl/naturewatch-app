import type * as mapboxgl from 'mapbox-gl';
import { featureCard, featureGroup, featuresAt } from '@/catalog/featureLayers';
import { cardFeature, type CardFeature } from '@/catalog/useFeatureCard';
import type MapLayer from '@/interfaces/MapLayerInterface';
import { ECOREGION_TYPE, placeTypeLabel } from '@/places/display';
import {
  ECOREGION_FILL,
  PLACE_FILL,
  RECOGNITION_FILL,
} from '@/places/usePlaceBoundaries';

/** A point on the map, in pixels from its top left corner. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** A drawn place under the cursor. */
export interface PlaceUnder {
  kind: 'place';
  id: string;
  /** `place_types.id`. */
  type: string;
}

/** A catalog feature under the cursor whose card opens at this zoom. */
export interface FeatureUnder {
  kind: 'feature';
  found: CardFeature;
  /** The card's title. */
  name: string;
  /** The feature's group, such as Mine or Dam. */
  type: string;
}

export type ItemUnder = PlaceUnder | FeatureUnder;

/** The map methods the lookup uses. */
type LookupMap = Pick<
  mapboxgl.Map,
  'getLayer' | 'getLayoutProperty' | 'queryRenderedFeatures' | 'getZoom'
> &
  Parameters<typeof featuresAt>[0];

/**
 * The type of a place by the layer it is drawn in.
 * @param layer - The fill layer id.
 * @param properties - The feature's properties.
 */
function placeType(layer: string, properties: Record<string, unknown>) {
  if (layer === ECOREGION_FILL) return ECOREGION_TYPE;
  if (layer === PLACE_FILL) return 'conservation_area';
  return String(properties.place_type_id ?? '');
}

/**
 * The drawn places under a point, top first: conservation areas and
 * recognitions before the ecoregion under them, as for a click. A place drawn
 * in several tiles counts once.
 * @param map - The map.
 * @param point - The point, in pixels.
 */
export function placesAt(map: LookupMap, point: ScreenPoint): PlaceUnder[] {
  const layers = [PLACE_FILL, RECOGNITION_FILL, ECOREGION_FILL].filter(
    layer =>
      map.getLayer(layer) &&
      map.getLayoutProperty(layer, 'visibility') !== 'none'
  );
  if (!layers.length) return [];
  const features = map.queryRenderedFeatures([point.x, point.y], { layers });
  const ordered = [
    ...features.filter(feature => feature.layer?.id !== ECOREGION_FILL),
    ...features.filter(feature => feature.layer?.id === ECOREGION_FILL),
  ];
  const seen = new Set<string>();
  return ordered.flatMap(feature => {
    const id = feature.properties?.id;
    if (id === undefined || id === null || id === '') return [];
    const key = String(id);
    if (seen.has(key)) return [];
    seen.add(key);
    return [
      {
        kind: 'place' as const,
        id: key,
        type: placeType(feature.layer?.id ?? '', feature.properties ?? {}),
      },
    ];
  });
}

/**
 * Everything under a point, top first: the drawn places, then the catalog
 * features whose cards open at this zoom.
 * @param map - The map.
 * @param point - The point, in pixels.
 * @param layers - The catalog layers.
 * @param year - The timeline year.
 */
export function itemsAt(
  map: LookupMap,
  point: ScreenPoint,
  layers: MapLayer[],
  year: number
): ItemUnder[] {
  const zoom = map.getZoom();
  const features = featuresAt(map, [point.x, point.y]).flatMap(hit => {
    const found = cardFeature(layers, year, hit, zoom);
    if (!found) return [];
    const group = found.part.groups.find(
      entry => entry.id === featureGroup(found.part, hit.properties)
    );
    const type =
      group?.label ??
      layers.find(entry => entry.features === found.parts)?.title ??
      '';
    return [
      {
        kind: 'feature' as const,
        found,
        name: featureCard(found.part, hit.properties).title,
        type,
      },
    ];
  });
  return [...placesAt(map, point), ...features];
}

/** The label of an item's type, such as Conservation area or Mine. */
export function itemTypeLabel(item: ItemUnder): string {
  return item.kind === 'place' ? placeTypeLabel(item.type) : item.type;
}

/**
 * Coordinates as Copy coordinates writes them, for example
 * `15.21000° S, 26.04000° E`.
 * @param lng - Longitude.
 * @param lat - Latitude.
 */
export function formatCoordinates(lng: number, lat: number): string {
  const latText = `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lngText = `${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? 'E' : 'W'}`;
  return `${latText}, ${lngText}`;
}
