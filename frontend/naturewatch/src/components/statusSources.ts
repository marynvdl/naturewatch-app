import type { Catalog } from '@/catalog/types';

/** One credit in the status strip, linked where it has a page. */
export interface StatusSource {
  name: string;
  url?: string;
}

/** The basemap's credit, always shown in full. Mapbox and OpenStreetMap require it. */
export const BASEMAP_CREDIT: StatusSource[] = [
  { name: '© Mapbox', url: 'https://www.mapbox.com/about/maps/' },
  { name: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
];

/** The satellite basemap's imagery. */
export const IMAGERY_CREDIT: StatusSource = { name: 'Imagery © Google' };

/**
 * The sources of what is drawn on the basemap, in the order the strip shows them.
 * @param catalog - The layer catalog.
 * @param visible - Titles of the layers that are on.
 * @param placesNotice - The conservation-areas notice while places are shown, or ''.
 * @returns The layers' sources in catalog order, then the places notice.
 */
export function statusSources(
  catalog: Catalog,
  visible: string[],
  placesNotice: string
): StatusSource[] {
  const layers = catalog.layers
    .filter(layer => visible.includes(layer.title) && layer.source)
    .map(layer => ({ name: layer.source!.name, url: layer.source!.url }));
  return placesNotice ? [...layers, { name: placesNotice }] : layers;
}

/**
 * The basemap's credit.
 * @param satellite - True on the satellite basemap.
 * @returns Mapbox and OpenStreetMap, and Google's imagery on satellite.
 */
export function basemapCredit(satellite: boolean): StatusSource[] {
  return satellite ? [...BASEMAP_CREDIT, IMAGERY_CREDIT] : BASEMAP_CREDIT;
}
