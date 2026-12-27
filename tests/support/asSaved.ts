/**
 * A value as it is once it was written in a file and read again. The readers only take this, because all that they read
 * comes from a file or from another program.
 */

import { type JsonValue, parseJson } from "../../core/formats/json.ts";

export function asSaved(value: object): JsonValue {
  return parseJson(JSON.stringify(value));
}
