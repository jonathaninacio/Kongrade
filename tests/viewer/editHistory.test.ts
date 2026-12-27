/** Undo and Redo: the steps of the changes of a mod. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { recorded, redone, startHistory, trimmed, undone } from "../../editor/viewer/document/editHistory.ts";

test("undo goes back step by step, redo forward again; nothing to undo or redo gives null", () => {
  let history = startHistory("a");
  assert.equal(undone(history), null);
  history = recorded(recorded(history, "b", 10), "c", 10);
  const back = undone(history);
  assert.equal(back?.present, "b");
  const twice = back === null ? null : undone(back);
  assert.equal(twice?.present, "a");
  assert.equal(twice === null ? undefined : undone(twice), null);
  const again = twice === null ? null : redone(twice);
  assert.equal(again?.present, "b");
  assert.equal(again === null ? undefined : redone(again)?.present, "c");
  assert.equal(redone(history), null);
});

test("a new edit after an undo drops what could be redone; the same document again is no step", () => {
  const history = recorded(recorded(startHistory("a"), "b", 10), "c", 10);
  const back = undone(history);
  assert.ok(back !== null);
  const branched = recorded(back, "d", 10);
  assert.deepEqual([branched.past, branched.present, branched.future], [["a", "b"], "d", []]);
  assert.equal(recorded(branched, "d", 10), branched);
});

test("at most the steps chosen are kept, the oldest dropped", () => {
  let history = startHistory(0);
  for (let step = 1; step <= 8; step++) {
    history = recorded(history, step, 5);
  }
  assert.deepEqual(history.past, [3, 4, 5, 6, 7]);
  assert.deepEqual(trimmed(history, 2).past, [6, 7]);
  assert.equal(trimmed(history, 50), history);
});
