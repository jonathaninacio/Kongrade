/** Several elements chosen with Shift, as in the lists of View and Create. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { selectionAfter } from "../../editor/viewer/screen/selection.ts";

test("a click keeps only what it hits; Shift adds it, or takes it out; the last one chosen is last", () => {
  assert.deepEqual(selectionAfter(["a", "b"], "c", false), ["c"]);
  assert.deepEqual(selectionAfter(["a", "b"], "c", true), ["a", "b", "c"]);
  assert.deepEqual(selectionAfter(["a", "b", "c"], "b", true), ["a", "c"]);
  assert.deepEqual(selectionAfter(["a"], "a", true), []);
  assert.deepEqual(selectionAfter(["a", "b"], null, false), []);
  assert.deepEqual(selectionAfter(["a", "b"], null, true), []);
});
