/**
 * Reads the fields of an element of the game, as Kongrade keeps them in JSON.
 *
 * The game has several kinds of numbers, and a JSON text only one. So a number says its kind, in an object with one
 * key: { "$f32": 1.5 }. These functions give the number itself. They also take a number without its kind.
 */

import { isJsonObject, type JsonObject, type JsonValue } from "./json.ts";

/** A value without its kind: 1.5 for { "$f32": 1.5 }. Any other value stays as it is. */
export function plainValue(value: JsonValue | undefined): JsonValue | undefined {
  if (!isJsonObject(value)) {
    return value;
  }
  const [first, ...others] = Object.entries(value);
  return first !== undefined && others.length === 0 && first[0].startsWith("$") ? first[1] : value;
}

/** The number of a field. Null when the field holds no number. */
export function numberOfField(fields: JsonObject, name: string): number | null {
  const value = plainValue(fields[name]);
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The number of a field, when it is a whole one. Null when it is not. */
export function wholeNumberOfField(fields: JsonObject, name: string): number | null {
  const number = numberOfField(fields, name);
  return Number.isInteger(number) ? number : null;
}

/** The text of a field. Null when the field holds no text, or an empty one. */
export function textOfField(fields: JsonObject, name: string): string | null {
  const value = plainValue(fields[name]);
  return typeof value === "string" && value !== "" ? value : null;
}
