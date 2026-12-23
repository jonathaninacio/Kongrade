/** Choosing several elements with Shift (editor/viewer/selection.ts), as View's and Create's lists do. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { selectionAfter } from "../../editor/viewer/selection.ts";

test("a click keeps only what it hits; Shift adds it, or takes it out; the last one chosen is last", () => {
  assert.deepEqual(selectionAfter(["a", "b"], "c", false), ["c"]);
  assert.deepEqual(selectionAfter(["a", "b"], "c", true), ["a", "b", "c"]);
  assert.deepEqual(selectionAfter(["a", "b", "c"], "b", true), ["a", "c"]);
  assert.deepEqual(selectionAfter(["a"], "a", true), []);
  assert.deepEqual(selectionAfter(["a", "b"], null, false), []);
  assert.deepEqual(selectionAfter(["a", "b"], null, true), []);
});
