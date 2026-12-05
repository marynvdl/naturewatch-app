import type { ExpressionSpecification } from 'mapbox-gl';

/** One class value and the colour the map should paint it. */
export interface ClassColor {
  value: number;
  color: string;
}

/** Mapbox raster paint that colours pixels from the red channel. */
export interface RasterColorPaint {
  'raster-color': ExpressionSpecification;
  'raster-color-mix': [number, number, number, number];
  'raster-color-range': [number, number];
  'raster-fade-duration': 0;
}

/** Mapbox raster paint for class-value tiles. */
export type ClassRasterPaint = RasterColorPaint;

/** Share-tile paint from the catalog. Opacity follows √share below solidZoom, or at every zoom without it. */
export interface SharePaint {
  color: string;
  /** Lighter colour on satellite, so the layer still reads against imagery. */
  colorSatellite?: string;
  steps: number;
  /** Zoom the solid rule starts at. Leave out to stay graded at every zoom. */
  solidZoom?: number;
  /** Opacity of the faintest shade. Leave out for 0.2. */
  minOpacity?: number;
  /** Values drawn from solidZoom, each in the layer colour at its opacity. Replaces the solid share ≥ 0.5 rule. */
  solidClasses?: { value: number; opacity: number }[];
}

/** Colour to paint share tiles on the current basemap. */
export function sharePaintColor(spec: SharePaint, satellite: boolean): string {
  return satellite && spec.colorSatellite ? spec.colorSatellite : spec.color;
}

/** Graded layer below solidZoom, solid layer from it. Without solidZoom, graded only. */
export interface ShareRasterPaint {
  graded: RasterColorPaint;
  solid?: RasterColorPaint;
  solidZoom?: number;
}

/** Status tiles: red = status × 16 + shade. */
const STATUS_STRIDE = 16;

/** Status-tile paint from the catalog. */
export interface StatusPaint {
  steps: number;
  minOpacity: number;
  statuses: {
    value: number;
    color: string;
    colorSatellite?: string;
    opacity: number;
  }[];
}

/**
 * Paint that colours status tiles, where red = status × 16 + shade, shade 1 to steps.
 * Each status draws in its colour. Its opacity rises from minOpacity × opacity at
 * shade 1 to opacity at the last shade, along √(shade / steps). Other values stay clear.
 * @param spec - Steps, floor, and the statuses with their colours and opacities.
 * @param satellite - Use each status's satellite colour when it has one.
 * @returns Mapbox raster paint for every status and shade.
 */
export function statusRasterPaint(
  spec: StatusPaint,
  satellite: boolean
): RasterColorPaint {
  const clear = 'rgba(0,0,0,0)';
  const expression: ExpressionSpecification = ['step', ['raster-value'], clear];
  const floor = spec.minOpacity;
  [...spec.statuses]
    .sort((a, b) => a.value - b.value)
    .forEach(status => {
      const rgb = hexRgb(
        satellite && status.colorSatellite
          ? status.colorSatellite
          : status.color
      );
      for (let shade = 1; shade <= spec.steps; shade++) {
        const rise = Math.sqrt(shade / spec.steps);
        const alpha = status.opacity * (floor + (1 - floor) * rise);
        expression.push(
          status.value * STATUS_STRIDE + shade - 0.5,
          rgba(rgb, Math.round(alpha * 1000) / 1000)
        );
      }
      expression.push(status.value * STATUS_STRIDE + spec.steps + 0.5, clear);
    });
  return {
    'raster-color-mix': RED_MIX,
    'raster-color-range': [0, 255],
    'raster-color': expression,
    'raster-fade-duration': 0,
  };
}

/** Opacity of the darkest shade. */
const MAX_OPACITY = 0.95;

const RED_MIX: RasterColorPaint['raster-color-mix'] = [255, 0, 0, 0];

/**
 * Paint that colours class-value tiles.
 * The PNG stores the class as an 8-bit gray value, so gray 1 is 1/255 in the texture.
 * Mapbox scales raster-color-mix down to fit the colour ramp, so a mix of 255
 * on red puts the class number back. A class that is not listed stays transparent.
 * Class 0 is the step's base colour. Fading between tile zooms blends those class
 * values and can paint a class that only exists in the other zoom, so the fade is off.
 * @param classes - Class values to colour.
 * @returns Mapbox raster paint for those classes.
 */
export function classRasterPaint(classes: ClassColor[]): ClassRasterPaint {
  const sorted = [...classes].sort((a, b) => a.value - b.value);
  const base = sorted.find(entry => entry.value <= 0);
  const stops = sorted.filter(entry => entry.value > 0);
  const expression: ExpressionSpecification = [
    'step',
    ['raster-value'],
    base ? base.color : 'rgba(0,0,0,0)',
  ];
  stops.forEach(entry => {
    expression.push(entry.value - 0.5, entry.color);
  });
  const top = Math.max(1, ...sorted.map(entry => entry.value));
  return {
    'raster-color-mix': RED_MIX,
    'raster-color-range': [0, top],
    'raster-color': expression,
    'raster-fade-duration': 0,
  };
}

/**
 * Paint that colours share tiles.
 * Index 0 is nodata. Shade k of `steps` stores red = 255 × (k / steps)², so the
 * shades sit evenly on √share. Opacity rises from minOpacity (0.2 when left out)
 * at shade 0 to 0.95 at the darkest shade, and is 0 where there is no share.
 * From solidZoom the map draws share ≥ 0.5 solid and the rest clear, or, when
 * solidClasses is set, each listed value at its opacity and the rest clear.
 * Without solidZoom there is no solid paint, and the graded paint holds at every zoom.
 * Two Mapbox layers, with maxzoom and minzoom at solidZoom, because a
 * zoom-dependent colour on one layer was not used.
 * @param spec - Colour, graded steps, the zoom that turns solid, and optional floor and classes.
 * @returns Graded paint, solid paint, and that zoom.
 */
export function shareRasterPaint(spec: SharePaint): ShareRasterPaint {
  const rgb = hexRgb(spec.color);
  const graded: ExpressionSpecification = [
    'interpolate',
    ['linear'],
    ['raster-value'],
    0,
    rgba(rgb, 0),
  ];
  const floor = spec.minOpacity ?? 0.2;
  for (let k = 1; k <= spec.steps; k++) {
    const share = (k / spec.steps) ** 2;
    graded.push(
      Math.max(1, Math.round(share * 255)),
      rgba(rgb, floor + (MAX_OPACITY - floor) * Math.sqrt(share))
    );
  }
  if (spec.solidZoom === undefined) return { graded: redChannelPaint(graded) };
  return {
    solidZoom: spec.solidZoom,
    graded: redChannelPaint(graded),
    solid: spec.solidClasses?.length
      ? classRasterPaint(
          spec.solidClasses.map(entry => ({
            value: entry.value,
            color: rgba(rgb, entry.opacity),
          }))
        )
      : redChannelPaint([
          'step',
          ['raster-value'],
          rgba(rgb, 0),
          128,
          rgba(rgb, 1),
        ]),
  };
}

/** Paint that reads the red channel as 0–255. */
function redChannelPaint(
  expression: ExpressionSpecification
): RasterColorPaint {
  return {
    'raster-color-mix': RED_MIX,
    'raster-color-range': [0, 255],
    'raster-color': expression,
    'raster-fade-duration': 0,
  };
}

/** RGB from a #rrggbb catalog colour. */
function hexRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** CSS rgba() from an RGB triple and an opacity. */
function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb.join(',')},${alpha})`;
}
