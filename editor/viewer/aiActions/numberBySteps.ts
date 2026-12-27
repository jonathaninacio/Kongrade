/**
 * Reads a number that a slider of the window can give.
 */

import type { JsonReader } from "../../../core/formats/jsonReaders.ts";
import type { NumberLimits } from "../../../core/formats/readJson.ts";

/** How far from a step a number can be: 0.3 is never written exactly in a computer. */
const ROUNDING_ERROR = 1e-6;

export function numberBySteps([low, high]: NumberLimits, step: number): JsonReader<number> {
  return (value, where) => {
    const steps = typeof value === "number" ? (value - low) / step : NaN;
    if (typeof value !== "number" || value < low || value > high || !(Math.abs(steps - Math.round(steps)) < ROUNDING_ERROR)) {
      throw new Error(`${where} must be ${low} to ${high}, by ${step}.`);
    }
    return value;
  };
}
