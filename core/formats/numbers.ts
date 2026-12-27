/**
 * Rounds the numbers of Kongrade. Without it, a computed number can be -3.5999999999999996 instead of -3.6.
 */

/** How many decimals a mod keeps. For a length in metres, the last one is a millimetre. */
const DATA_DECIMALS = 3;
/** How many decimals the user sees. */
export const SHOWN_DECIMALS = 2;

/** Never gives "-0". */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

/** A number as a mod keeps it. */
export function dataNumber(value: number): number {
  return roundTo(value, DATA_DECIMALS);
}

/** A number as the user sees it. */
export function shownNumber(value: number): string {
  return String(roundTo(value, SHOWN_DECIMALS));
}

/** Several numbers as the user sees them: "1, 2.5, 3". */
export function shownNumbers(values: readonly number[]): string {
  return values.map(shownNumber).join(", ");
}
