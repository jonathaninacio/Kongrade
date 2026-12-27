/**
 * Reads values of a JSON text that must have a given shape. Each function stops with an error that says where the
 * problem is, and what was expected.
 */

import type { Vector3 } from "../geometry/vector3.ts";
import { isOneOf } from "../lists.ts";
import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "./json.ts";

/** `shape` ends the error's sentence: "an object { "position", "radius" }". */
export function requireJsonObject(value: JsonValue | undefined, where: string, shape: string): JsonObject {
  if (!isJsonObject(value)) {
    throw new Error(`${where} must be ${shape}.`);
  }
  return value;
}

/** `shape` ends the error's sentence: "a list of 1 to 64 models". */
export function requireJsonList(value: JsonValue | undefined, where: string, shape: string): readonly JsonValue[] {
  if (!isJsonList(value)) {
    throw new Error(`${where} must be ${shape}.`);
  }
  return value;
}

export function requireOneOf<Choice extends string | number>(choices: readonly Choice[], value: JsonValue | undefined, where: string): Choice {
  if (!isOneOf(choices, value)) {
    throw new Error(`${where} must be one of ${choices.join(", ")}.`);
  }
  return value;
}

/** The lowest and the highest number that are accepted. */
export type NumberLimits = readonly [low: number, high: number];

export function requireNumberIn(value: JsonValue | undefined, where: string, [low, high]: NumberLimits): number {
  if (!isNumberIn(value, [low, high])) {
    throw new Error(`${where} must be a number from ${low} to ${high}.`);
  }
  return value;
}

export function requireWholeNumberIn(value: JsonValue | undefined, where: string, [low, high]: NumberLimits): number {
  if (!isNumberIn(value, [low, high]) || !Number.isInteger(value)) {
    throw new Error(`${where} must be a whole number from ${low} to ${high}.`);
  }
  return value;
}

function isNumberIn(value: JsonValue | undefined, [low, high]: NumberLimits): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

/** A place, a turn or a size, written [x, y, z]. */
export function requireThreeNumbers(value: JsonValue | undefined, where: string, limits: NumberLimits): Vector3 {
  if (!isJsonList(value) || value.length !== 3) {
    throw new Error(`${where} must be three numbers.`);
  }
  return [requireNumberIn(value[0], where, limits), requireNumberIn(value[1], where, limits), requireNumberIn(value[2], where, limits)];
}

/** A text that has the form of a name. `pattern` says which characters it can have. */
export function requireNameLike(value: JsonValue | undefined, where: string, pattern: RegExp): string {
  if (typeof value !== "string" || !pattern.test(value)) {
    throw new Error(`${where} is not a valid name.`);
  }
  return value;
}
