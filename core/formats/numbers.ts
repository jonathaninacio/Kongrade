/**
 * How Kongrade rounds its numbers: the data keeps 3 decimals at most (a millimetre for a length
 * in metres), what the user reads 2 at most. Computed values (a box measured in cells, a turn) otherwise show float
 * noise such as -3.5999999999999996.
 */

/** Decimals kept in the data: the mod's document and its patch. */
export const DATA_DECIMALS = 3;
/** Decimals shown to the user. */
export const SHOWN_DECIMALS = 2;

/** A number rounded to `decimals` decimals, without "-0". */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

/** A number as the data keeps it (3 decimals at most). */
export function dataNumber(value: number): number {
  return roundTo(value, DATA_DECIMALS);
}

/** A number as the user reads it (2 decimals at most, no trailing zeros). */
export function shownNumber(value: number): string {
  return String(roundTo(value, SHOWN_DECIMALS));
}

/** Numbers as the user reads them, separated by ", ". */
export function shownNumbers(values: readonly number[]): string {
  return values.map(shownNumber).join(", ");
}
