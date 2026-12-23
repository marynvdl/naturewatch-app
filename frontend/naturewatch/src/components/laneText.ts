import { layerCoverage, type YearCoverage } from '@/catalog';
import type MapLayer from '@/interfaces/MapLayerInterface';

/** Consecutive years a layer shows the same way. */
export interface LaneRun {
  kind: 'data' | 'carried' | 'none';
  /** The year shown, for carried years. */
  from?: number;
  first: number;
  last: number;
}

/**
 * Group a layer's years into runs that show the same way.
 * @param coverage - The layer's coverage, in year order.
 * @returns One run per stretch of data, of one carried year, or of nothing drawn.
 */
export function laneRuns(coverage: YearCoverage[]): LaneRun[] {
  const runs: LaneRun[] = [];
  for (const entry of coverage) {
    const from = entry.kind === 'carried' ? entry.from : undefined;
    const last = runs[runs.length - 1];
    if (last && last.kind === entry.kind && last.from === from) {
      last.last = entry.year;
      continue;
    }
    runs.push({ kind: entry.kind, from, first: entry.year, last: entry.year });
  }
  return runs;
}

/** "carried forward from 2024", or "carried back from 2023" for a year before the one shown. */
function carried(year: number, from: number): string {
  return from > year
    ? `carried back from ${from}`
    : `carried forward from ${from}`;
}

/** "2015–2024", or one year. */
function span(first: number, last: number, dash = '–'): string {
  return first === last ? String(first) : `${first}${dash}${last}`;
}

/**
 * Hover text for one year of a lane.
 * @param title - The layer's title.
 * @param entry - What the layer shows that year.
 * @param since - The year the data starts, said on the first year's dot when it is earlier.
 * @returns For example "Crops 2025 · carried forward from 2024".
 */
export function yearText(
  title: string,
  entry: YearCoverage,
  since?: number
): string {
  if (entry.kind === 'data') {
    return since === undefined
      ? `${title} ${entry.year}`
      : `${title} ${entry.year} · since ${since}`;
  }
  if (entry.kind === 'carried') {
    return `${title} ${entry.year} · ${carried(entry.year, entry.from)}`;
  }
  return `${title} ${entry.year} · not drawn`;
}

/**
 * A lane in words, for screen readers.
 * @returns For example "Crops: data 2015 to 2024, 2025 carried forward from 2024."
 */
export function laneSummary(
  title: string,
  coverage: YearCoverage[],
  since?: number
): string {
  const parts = laneRuns(coverage).map(run => {
    const years = span(run.first, run.last, ' to ');
    if (run.kind === 'data') return `data ${years}`;
    if (run.kind === 'carried' && run.from !== undefined) {
      return `${years} ${carried(run.first, run.from)}`;
    }
    return `${years} not drawn`;
  });
  const before = since === undefined ? '' : `, with data since ${since}`;
  return `${title}: ${parts.join(', ')}${before}.`;
}

/**
 * Layers that show another year, or nothing, in the selected year.
 * @param layers - The layers that are on.
 * @param year - The selected year.
 * @returns How many of them have no data of their own in that year.
 */
export function layersWithoutYear(layers: MapLayer[], year: number): number {
  return layers.filter(layer => layerCoverage(layer, [year])[0].kind !== 'data')
    .length;
}

/** Width of the slider in px on a wide screen. Its first and last year marks sit MARK_INSET in from each end. */
export const SLIDER_WIDTH = 300;
export const MARK_INSET = 8;

/** The distance from the first year mark to the last, for a slider this wide. */
function markSpan(width: number): number {
  return Math.max(0, width - 2 * MARK_INSET);
}

/**
 * Where a year's mark sits, in whole px from the first mark.
 * Whole pixels keep the marks, the dots, the lines and the hover line in the same columns.
 * @param year - The year.
 * @param years - Timeline years, in order.
 * @param width - The slider's width in px.
 */
export function yearOffset(
  year: number,
  years: number[],
  width = SLIDER_WIDTH
): number {
  const span = markSpan(width);
  const first = years[0];
  const last = years[years.length - 1];
  if (last === first) return Math.round(span / 2);
  return Math.round(((year - first) / (last - first)) * span);
}

/**
 * CSS left of a mark's centre: the middle of its pixel, so a 1px line and odd-sized dots stay sharp.
 * @param year - The year.
 * @param years - Timeline years, in order.
 * @param width - The slider's width in px.
 */
export function markLeft(
  year: number,
  years: number[],
  width = SLIDER_WIDTH
): string {
  return `${yearOffset(year, years, width) + 0.5}px`;
}

/**
 * The year whose mark is nearest a point.
 * @param x - Distance in px from the first mark.
 * @param years - Timeline years, in order.
 * @param width - The slider's width in px.
 */
export function nearestYear(
  x: number,
  years: number[],
  width = SLIDER_WIDTH
): number {
  const span = markSpan(width);
  const first = years[0];
  const last = years[years.length - 1];
  if (span === 0) return first;
  const step = Math.round((x / span) * (last - first));
  return first + Math.min(last - first, Math.max(0, step));
}

/** A line between two drawn years: solid between years with data, dotted where either is carried. */
export interface LaneSegment {
  first: number;
  last: number;
  style: 'solid' | 'dotted';
}

/**
 * The lines of a lane, from dot to dot. Neighbouring years of the same style join into one line.
 * @param coverage - The layer's coverage, in year order.
 */
export function laneSegments(coverage: YearCoverage[]): LaneSegment[] {
  const segments: LaneSegment[] = [];
  for (let i = 1; i < coverage.length; i += 1) {
    const before = coverage[i - 1];
    const after = coverage[i];
    if (before.kind === 'none' || after.kind === 'none') continue;
    const style =
      before.kind === 'data' && after.kind === 'data' ? 'solid' : 'dotted';
    const last = segments[segments.length - 1];
    if (last && last.style === style && last.last === before.year) {
      last.last = after.year;
      continue;
    }
    segments.push({ first: before.year, last: after.year, style });
  }
  return segments;
}
