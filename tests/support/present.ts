/** Reads a value that must be there. */

import assert from "node:assert/strict";

/** The value. The test fails when there is none. */
export function present<Value>(value: Value | null | undefined): Value {
  assert.ok(value !== null && value !== undefined, "a value is missing");
  return value;
}
