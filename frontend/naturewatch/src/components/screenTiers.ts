/**
 * The three size tiers of the map (docs/parcels/sooty-earth-ui.md). Full is
 * everything that is neither phone nor compact.
 *
 * CSS cannot import these strings, so each `@media` rule for a tier repeats
 * the query and names this file.
 */

/** A phone: 720px wide or less. */
export const PHONE = '(max-width: 720px)';

/** Wider than a phone, but 820px tall or less, or 1366px wide or less. */
export const COMPACT =
  '(min-width: 721px) and (max-height: 820px), (min-width: 721px) and (max-width: 1366px)';

/** Too short for two open panels. Opening one closes the others. */
export const SHORT = '(max-height: 640px)';
