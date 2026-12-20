/** The view the map opens on: where it is centred, how close, and its turn and tilt. */
export interface StartView {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

/** The browser storage key of the last view. */
export const START_VIEW_KEY = 'naturewatch:view';

/** The whole of Africa, for a first visit. */
export const AFRICA_VIEW: StartView = {
  center: [20, 2],
  zoom: 2.5,
  bearing: 0,
  pitch: 0,
};

/**
 * Whether a value is a finite number between two limits.
 * @param value - The value to check.
 * @param min - The lowest allowed.
 * @param max - The highest allowed.
 * @returns True when it is a number in range.
 */
function within(value: unknown, min: number, max: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

/**
 * Read a stored view, or null when any part of it is missing or out of range.
 * @param text - The stored text.
 * @returns The view, or null.
 */
export function parseStartView(text: string | null): StartView | null {
  if (!text) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const { center, zoom, bearing, pitch } = value as Record<string, unknown>;
  if (!Array.isArray(center) || center.length !== 2) return null;
  const [lng, lat] = center;
  if (!within(lng, -180, 180) || !within(lat, -90, 90)) return null;
  if (!within(zoom, 0, 24) || !within(bearing, -360, 360)) return null;
  if (!within(pitch, 0, 85)) return null;
  return { center: [lng, lat], zoom, bearing, pitch };
}

/**
 * The view to open on: the last one kept in the browser, or Africa.
 * @param storage - Where the view is kept. Left out, the browser's.
 * @returns The view.
 */
export function loadStartView(storage?: Storage): StartView {
  try {
    const kept = (storage ?? window.localStorage).getItem(START_VIEW_KEY);
    return parseStartView(kept) ?? AFRICA_VIEW;
  } catch {
    return AFRICA_VIEW;
  }
}

/**
 * Keep a view for the next visit. Storage that is full or blocked is skipped.
 * @param view - The view.
 * @param storage - Where to keep it. Left out, the browser's.
 */
export function saveStartView(view: StartView, storage?: Storage): void {
  try {
    (storage ?? window.localStorage).setItem(
      START_VIEW_KEY,
      JSON.stringify(view)
    );
  } catch {
    // The view is a convenience; the map works without it.
  }
}
