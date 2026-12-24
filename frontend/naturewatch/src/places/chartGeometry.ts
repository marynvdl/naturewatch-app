/**
 * The maths the Landscape tab's charts share: columns a year, a rounded axis,
 * the hover's place, and sparkline points. The charts draw with Vue, not a
 * chart library.
 */

/**
 * The column under the pointer, when a plot is split into one column a year.
 * @param x - The pointer's distance from the plot's left edge.
 * @param width - The plot's width.
 * @param count - How many columns.
 * @returns The column's index, kept inside the plot, or null.
 */
export function columnAt(
  x: number,
  width: number,
  count: number
): number | null {
  if (!width || !count) return null;
  return Math.min(count - 1, Math.max(0, Math.floor((x / width) * count)));
}

/**
 * Where a column's centre is.
 * @returns Percent of the plot's width.
 */
export function columnCentre(index: number, count: number): number {
  return ((index + 0.5) * 100) / Math.max(count, 1);
}

/**
 * The hover over a column, kept inside the plot at the edges.
 * @param at - The column's centre, in percent.
 * @returns CSS for the hover.
 */
export function tipPlacement(at: number): { left: string; transform: string } {
  const shift = at < 25 ? '-10%' : at > 75 ? '-90%' : '-50%';
  return { left: `${at}%`, transform: `translateX(${shift})` };
}

/**
 * A clean axis top at or above a value: 1, 1.5, 2, 2.5, 3, 4, 5, 6 or 8 times
 * a power of ten.
 * @param value - The largest value plotted.
 * @returns The axis top, or 0 when nothing is plotted.
 */
export function niceCeiling(value: number): number {
  if (!(value > 0)) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
    item => item * power >= value * (1 - 1e-9)
  );
  return (step ?? 10) * power;
}

/**
 * The points of a sparkline.
 * @param values - One value a year, in order.
 * @param box - The sparkline's size.
 * @param box.width - Its width.
 * @param box.height - Its height.
 * @param box.pad - Room left at the edges, for the mark.
 * @returns x and y in the sparkline's own units. All values at 0 lie on the baseline.
 */
export function sparklinePoints(
  values: number[],
  box: { width: number; height: number; pad: number }
): { x: number; y: number }[] {
  const max = Math.max(...values, 0);
  const step =
    values.length > 1 ? (box.width - 2 * box.pad) / (values.length - 1) : 0;
  return values.map((value, index) => ({
    x: box.pad + index * step,
    y:
      box.height -
      box.pad -
      (max > 0 ? (value / max) * (box.height - 2 * box.pad) : 0),
  }));
}

/**
 * A percent on an axis: whole numbers without decimals.
 * @param percent - 0 to 100.
 * @returns Such as "100%", "2.5%" or "0.4%".
 */
export function formatAxisPercent(percent: number): string {
  return `${Number(percent.toPrecision(2)).toLocaleString('en-GB')}%`;
}
