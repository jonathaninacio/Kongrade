/**
 * The moves of the editor, written into a patch. An axis that changed has one "setField". It changes when the element
 * moves again, and goes away when the element is back.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { TransformEdit } from "../../core/bnzon/transformEdit.ts";
import { float32Text, withTransformEdits } from "../../core/bnzon/transformEdits.ts";

const example = readFileSync(join(import.meta.dirname, "..", "mods", "race-death-slab.bnzon"), "utf-8");

const move: TransformEdit = {
  map: "RaceLevelStage",
  scenario: 1,
  list: "ObjectList",
  objectId: "48f88d93-fb6b-4b05-86b2-f0b8a1a2ab76",
  field: "Translate",
  axis: "X",
  expected: 214.72036743164062,
  value: 220.5,
};

test("a 32-bit float is written with its shortest decimals", () => {
  assert.equal(float32Text(214.72036743164062), "214.72037");
  assert.equal(float32Text(1), "1");
  assert.equal(float32Text(-342.8), "-342.8");
});

test("a move adds one setField at the end and keeps the rest of the file as written", () => {
  const text = withTransformEdits(example, [move]);
  const patch = parseBnzon(text);
  assert.equal(patch.operations.length, 3);
  const added = patch.operations[2];
  assert.equal(added?.operation, "setField");
  assert.ok(added?.operation === "setField");
  assert.deepEqual(added.field, ["Translate", "X"]);
  assert.deepEqual(added.scenarios, [1]);
  assert.ok(text.includes('"value": { "$f32": 220.5 }'));
  assert.ok(text.includes('"expected": { "$f32": 214.72037 }'));
  // The header does not change, and neither do the operations that were already there.
  assert.ok(text.startsWith(example.slice(0, example.indexOf('"operations"'))));
  const newline = example.includes("\r\n") ? "\r\n" : "\n";
  assert.ok(text.includes(`"field": "Scale.Y",${newline}      "expected": { "$f32": 50 },`));
});

test("a second move of the same axis changes its value, and moving it back takes it out", () => {
  const once = withTransformEdits(example, [move]);
  const twice = withTransformEdits(once, [{ ...move, expected: 220.5, value: 230 }]);
  const patch = parseBnzon(twice);
  assert.equal(patch.operations.length, 3);
  // The expected value stays the one before the first move.
  assert.ok(twice.includes('"expected": { "$f32": 214.72037 }'));
  assert.ok(twice.includes('"value": { "$f32": 230 }'));
  const back = withTransformEdits(twice, [{ ...move, expected: 230, value: 214.72036743164062 }]);
  assert.equal(parseBnzon(back).operations.length, 2);
  assert.equal(back, example);
});

test("an axis that did not change writes nothing", () => {
  assert.equal(withTransformEdits(example, [{ ...move, value: move.expected }]), example);
});
