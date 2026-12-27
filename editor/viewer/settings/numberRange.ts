/**
 * The numbers that a slider can give.
 */

import type { JsonValue } from "../../../core/formats/json.ts";

export interface NumberRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** The nearest number that the slider can give. `usual` is the answer when the value is not a number. */
export function nearestIn({ min, max, step }: NumberRange, value: JsonValue | undefined, usual: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return usual;
  }
  // The steps are tenths of one, or larger. Without `toFixed`, a step such as 0.1 leaves a tiny error.
  const nearest = Number((Math.round(value / step) * step).toFixed(1));
  return Math.min(max, Math.max(min, nearest));
}
