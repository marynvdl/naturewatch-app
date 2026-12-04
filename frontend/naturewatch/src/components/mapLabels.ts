/**
 * Whether the Labels toggle shows and hides a layer: the basemap's own symbol
 * and line layers, which read Mapbox tilesets. The layers the app adds read
 * its own GeoJSON or tiles, and keep their own visibility: Measure, the
 * corrections, the places, and the catalog layers.
 * @param layer - A style layer.
 * @param layer.type - Its type, for example `symbol` or `line`.
 * @param layer.source - The id of the source it reads, if any.
 * @param sources - The style's sources, by id.
 * @returns True when Labels shows and hides it.
 */
export function togglesWithLabels(
  layer: { type: string; source?: unknown },
  sources: Record<string, { url?: string }>
): boolean {
  if (layer.type !== 'symbol' && layer.type !== 'line') return false;
  if (typeof layer.source !== 'string') return false;
  return sources[layer.source]?.url?.startsWith('mapbox://') ?? false;
}
