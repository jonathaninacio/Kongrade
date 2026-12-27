/**
 * Reads the values that the page sends with its requests. Each function stops with an error when the value is wrong.
 */

import type { JsonValue } from "../../core/formats/json.ts";

/** The name of something of the game: a map, a model, a character, a material. It can never lead to another folder. */
const NAME = /^[0-9A-Za-z_]{1,128}$/;
/** The Id of an element of a map. */
const ELEMENT_ID = /^[0-9A-Za-z-]{1,64}$/;
/** More scenarios than any map of the game has. */
const MOST_SCENARIOS = 999;

/** `what` ends the error's sentence: "a map". */
export function readName(value: JsonValue | undefined, what: string): string {
  if (typeof value !== "string" || !NAME.test(value)) {
    throw new Error(`This is not the name of ${what}.`);
  }
  return value;
}

export function readElementId(value: JsonValue | undefined): string {
  if (typeof value !== "string" || !ELEMENT_ID.test(value)) {
    throw new Error("This is not the Id of an element.");
  }
  return value;
}

export function readWholeNumber(value: JsonValue | undefined, [lowest, highest]: readonly [number, number], what: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < lowest || value > highest) {
    throw new Error(`This is not ${what}.`);
  }
  return value;
}

export function readScenario(value: JsonValue | undefined): number {
  return readWholeNumber(value, [1, MOST_SCENARIOS], "a scenario");
}
