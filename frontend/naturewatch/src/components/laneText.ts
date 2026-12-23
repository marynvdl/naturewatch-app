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

/** "carried from 2024", or "carried back from 2023" for a year before the one shown. */
function carried(year: number, from: number): string {
  return from > year ? `carried back from ${from}` : `carried from ${from}`;
}

/** "2015–2024", or one year. */
function span(first: number, last: number, dash = '–'): string {
  return first === last ? String(first) : `${first}${dash}${last}`;
}

/**
 * Hover text for one year of a lane.
 * @returns For example "Crops 2025 · carried from 2024".
 */
export function yearText(title: string, entry: YearCoverage): string {
  if (entry.kind === 'data') return `${title} ${entry.year} · data`;
  if (entry.kind === 'carried') {
    return `${title} ${entry.year} · ${carried(entry.year, entry.from)}`;
  }
  return `${title} ${entry.year} · not drawn`;
}

/**
 * Hover text for a run of a lane.
 * @returns For example "Crops · data 2015–2024".
 */
export function runText(title: string, run: LaneRun): string {
  if (run.kind === 'data')
    return `${title} · data ${span(run.first, run.last)}`;
  if (run.kind === 'carried' && run.from !== undefined) {
    return `${title} · ${carried(run.first, run.from)}`;
  }
  return `${title} · not drawn`;
}

/**
 * A lane in words, for screen readers.
 * @returns For example "Crops: data 2015 to 2024, 2025 carried from 2024."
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

/**
 * Where a year sits along the slider, in percent.
 * @param year - The year.
 * @param years - Timeline years, in order.
 */
export function yearPercent(year: number, years: number[]): number {
  const first = years[0];
  const last = years[years.length - 1];
  if (last === first) return 50;
  return ((year - first) / (last - first)) * 100;
}

/**
 * Where a run's line starts and how wide it is, in percent: half a year either side, kept on the slider.
 */
export function runExtent(
  run: LaneRun,
  years: number[]
): { left: number; width: number; middle: number } {
  const half = years.length > 1 ? 50 / (years.length - 1) : 50;
  const left = Math.max(0, yearPercent(run.first, years) - half);
  const right = Math.min(100, yearPercent(run.last, years) + half);
  return { left, width: right - left, middle: (left + right) / 2 };
}
