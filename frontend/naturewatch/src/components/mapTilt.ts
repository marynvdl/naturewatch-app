import type * as mapboxgl from 'mapbox-gl';

/** Degrees of tilt per pixel dragged, as Mapbox's own tilt. */
const DEGREES_PER_PIXEL = 0.5;

/**
 * Tilt the map only while Ctrl is held: dragging up tilts it, down levels it.
 * Mapbox's right-drag and two-finger tilts are off in the map options, so a
 * busy pan cannot tilt the map by accident. Ctrl-drag still rotates as well.
 * @param map - The Mapbox map.
 */
export function ctrlTilt(map: mapboxgl.Map) {
  map.on('mousedown', event => {
    const start = event.originalEvent;
    if (!start.ctrlKey || start.button !== 0) return;
    const startPitch = map.getPitch();
    const onMove = (move: MouseEvent) => {
      const pitch =
        startPitch - (move.clientY - start.clientY) * DEGREES_PER_PIXEL;
      map.jumpTo({ pitch: Math.max(0, Math.min(map.getMaxPitch(), pitch)) });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });
}
