/** A move the app makes: a glide for a short one, a flight for a long one. */
export interface MoveKind {
  kind: 'glide' | 'flight';
  /** How long it takes, in ms. */
  duration: number;
}

/** The longest move, in widths of the current view, that still glides. */
export const GLIDE_MAX_SCREENS = 2;
/** The largest change of zoom that still glides. */
export const GLIDE_MAX_ZOOM_CHANGE = 4;
/** How long a glide takes, in ms, from the shortest to the longest. */
export const GLIDE_MS = { min: 1500, max: 2500 } as const;

/**
 * How long a flight takes, in ms. It is set, not left to the flight's speed,
 * which takes 15 s or more across the world and creeps at the end.
 */
export const FLIGHT_MS = { min: 4000, max: 8000 } as const;

/**
 * A long move: a flight with a low arc. Without `essential`, a reduced-motion
 * setting still skips it.
 */
export const FLIGHT = { curve: 1.2 } as const;

/** The Earth's mean radius, in km. */
const EARTH_KM = 6371;
/** The Earth's circumference at the equator, in m. */
const EQUATOR_M = 40075016.686;
/** Mapbox GL JS tile size, in px. */
const TILE_PX = 512;

/**
 * Great-circle distance between two points.
 * @param a - Longitude and latitude, in degrees.
 * @param b - Longitude and latitude, in degrees.
 * @returns The distance, in km.
 */
export function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLng = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * How wide the view is on the ground, at its centre.
 * @param widthPx - The map's width, in px.
 * @param zoom - The zoom.
 * @param lat - The latitude of the centre, in degrees.
 * @returns The width, in km.
 */
export function viewWidthKm(widthPx: number, zoom: number, lat: number) {
  const metresPerPx =
    (EQUATOR_M * Math.cos((lat * Math.PI) / 180)) / (TILE_PX * 2 ** zoom);
  return (widthPx * metresPerPx) / 1000;
}

/**
 * Whether a move glides or flies, and how long it takes. A move within about
 * two widths of the view and four zoom levels glides; a longer one flies,
 * rising to show where it goes, longer the further it goes.
 * @param screens - The distance, in widths of the current view.
 * @param zoomChange - The change of zoom, either way.
 * @returns The kind of move.
 */
export function moveKind(screens: number, zoomChange: number): MoveKind {
  const zoom = Math.abs(zoomChange);
  if (!(screens <= GLIDE_MAX_SCREENS) || zoom > GLIDE_MAX_ZOOM_CHANGE) {
    // A second more for each doubling of the distance or each two zoom levels
    const far = Number.isFinite(screens) ? Math.log2(Math.max(1, screens)) : 99;
    const duration = FLIGHT_MS.min - 1000 + 1000 * Math.max(far, zoom / 2);
    return {
      kind: 'flight',
      duration: Math.round(
        Math.min(FLIGHT_MS.max, Math.max(FLIGHT_MS.min, duration))
      ),
    };
  }
  const share = Math.min(
    1,
    Math.max(screens / GLIDE_MAX_SCREENS, zoom / GLIDE_MAX_ZOOM_CHANGE)
  );
  return {
    kind: 'glide',
    duration: Math.round(GLIDE_MS.min + share * (GLIDE_MS.max - GLIDE_MS.min)),
  };
}

/**
 * Slow at both ends, for a move that starts and stops gently.
 * @param t - Progress, 0 to 1.
 * @returns Eased progress, 0 to 1.
 */
export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}
