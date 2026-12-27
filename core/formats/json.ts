/**
 * The values that a JSON text can hold, and the functions that read them.
 *
 * Everything that Kongrade reads from outside comes in as JSON: a patch, a session, a setting, a message of an AI app.
 * Its type is then `JsonValue`, and nothing more is known about it. The code that reads it checks each value, and gives
 * it its real type.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

export type JsonValue = string | number | boolean | null | readonly JsonValue[] | JsonObject;

/** An object of a JSON text. A key that the text does not have gives `undefined`. */
export interface JsonObject {
  readonly [key: string]: JsonValue | undefined;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The same as `Array.isArray`, which does not know the type of a list that cannot be changed. */
export function isJsonList(value: JsonValue | undefined): value is readonly JsonValue[] {
  return Array.isArray(value);
}

/** Reads a JSON text. Stops with the error of `JSON.parse` when the text is not JSON. */
export function parseJson(text: string): JsonValue {
  const value: JsonValue = JSON.parse(text);
  return value;
}
