/**
 * Mods that were made to do harm.
 * A mod can come from anyone. Each test here is a trap that a mod can set. The project refuses it at once, with a
 * sentence that says where the problem is.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../../core/bnzon/patchTypes.ts";
import { isRiskyPatch } from "../../core/bnzon/riskyPatch.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { growPiece } from "../../core/voxel/pieces/changePiece.ts";
import { resamplePiece } from "../../core/voxel/pieces/resamplePiece.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import { racePatchText } from "../support/madeFiles.ts";
import { sublayerText } from "../support/sublayerTexts.ts";

const read = (changes: JsonObject): BnzonPatch => parseBnzon(sublayerText([], changes));
const NPC = {
  operation: "addTalkingNpc",
  fromMap: "RaceLevelStage",
  copyOf: "00000000-0000-0000-0000-000000000000",
  idSeed: "npc",
  moveTo: { X: 0, Y: 0, Z: 0 },
  line: "Hello",
};
const RAIN = {
  center: { X: 0, Y: 20, Z: 0 }, rotation: { X: 0, Y: 0, Z: 0 }, scale: { X: 1, Y: 1, Z: 1 }, material: "Snow_Type_00", target: "*",
  shapeWidth: 2, shapeHeight: 1, interval: 1,
};
const block = (rainfalls: readonly JsonValue[]): JsonObject => ({
  operation: "addVoxelPiece", name: "Piece", idSeed: "piece", partsType: "Default", position: { X: 0, Y: 0, Z: 0 },
  solids: {
    solids: [
      {
        form: "cube",
        effect: "write",
        center: { X: 0, Y: 0, Z: 0 },
        size: { X: 4, Y: 4, Z: 4 },
        rotation: { X: 0, Y: 0, Z: 0 },
        material: "Rock_Type_00",
      },
    ],
    rotation: { X: 0, Y: 0, Z: 0 },
    scale: { X: 1, Y: 1, Z: 1 },
    cellSize: 1,
    rainfalls,
  },
});

test("the mod these tests change is a good one", () => {
  assert.equal(read({}).name, "Cave");
  assert.equal(isRiskyPatch(read({})), false);
});

test("a name that hides, turns around or never ends is refused", () => {
  for (const [name, reason] of [
    [
      "Red\u202eXmas",
      /patch\.name .*U\+202E/,
    ], [
      "Red\u200bXmas",
      /patch\.name .*U\+200B/,
    ], [
      "Red\nXmas",
      /patch\.name .*U\+000A/,
    ], [
      "Hi\u{e0041}",
      /patch\.name .*U\+E0041/,
    ], [
      "x".repeat(201),
      /patch\.name has 201 characters; 200 at most/,
    ],
  ] as const) {
    assert.throws(() => read({ name }), reason);
    assert.throws(() => read({ author: name }), /patch\.author/);
    assert.throws(() => read({ sublayerNames: [name] }), /patch\.sublayerNames/);
  }
  assert.throws(() => read({ idNamespace: "a\u0000b" }), /patch\.idNamespace/);
  assert.throws(() => read({ description: "x".repeat(10_001) }), /patch\.description has 10001 characters/);
  assert.equal(read({ description: "Two\nlines 🍌 <b>not bold</b>" }).description, "Two\nlines 🍌 <b>not bold</b>", "a text stays a text");
});

test("a file made to fill the memory or to never end is refused", () => {
  assert.throws(() => read({ comment: "x".repeat(20_001) }), /20001 characters; 20000 at most/);
  assert.throws(() => parseBnzon(`${sublayerText([]).slice(0, -1)},"x":${"[".repeat(5000)}${"]".repeat(5000)}}`), /levels deep/);
  assert.throws(() => read({ layerCount: 1e9 }), /from 1 to 99/);
  assert.throws(() => read({ operations: Array.from({ length: 100_001 }, () => 0) }), /100001 operations; 100000 at most/);
  assert.throws(() => read({ exit: { position: { X: 1e12, Y: -40, Z: 0 }, direction: 0, radius: 15 } }), /must be from -1000000 to 1000000/);
});

test("a dialogue only holds the game's codes, in every language", () => {
  const line = (more: JsonObject): (() => void) => () => read({ operations: [{ ...NPC, ...more }] });
  assert.throws(line({ line: "Hi [[999.7:ffffffff]]" }), /operations\[0\]\.line: "\[\[999\.7:ffffffff\]\]" is not a code of the game/);
  assert.throws(line({ lines: { EUfr: "Salut [[10.0:00ff0041]]" } }), /operations\[0\]\.lines\.EUfr: .* is not a code of the game/);
  assert.throws(line({ line: "[".repeat(90_000) }), /90000 characters; 20000 at most/);
  assert.throws(line({ line: "Hi\u000e\u0000" }), /holds a character that no text of a mod may have/);
});

test("a number too large for the game is refused, not made infinite", () => {
  const copy = (value: JsonObject): (() => void) => () => read({
    operations: [
      { operation: "copyObject", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: "a", idSeed: "s", set: { "Scale.X": value } },
    ],
  });
  assert.throws(copy({ $f32: 1e300 }), /needs a number a 32-bit float can hold/);
  assert.doesNotThrow(copy({ $f32: 2.5 }));
});

test("a mod gives the game short texts and checked numbers, never raw bytes", () => {
  const copy = (value: JsonValue): (() => void) => () => read({
    operations: [
      { operation: "copyObject", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: "a", idSeed: "s", set: { Name: value } },
    ],
  });
  assert.doesNotThrow(copy("Rock"));
  assert.throws(copy("x".repeat(513)), /holds a text of more than 512 characters/);
  assert.throws(copy({ Deep: [{ Name: "x".repeat(513) }] }), /holds a text of more than 512 characters/);
  // The bytes of a number can say anything, such as an infinite number (0x7f800000).
  assert.throws(copy({ $raw: { type: 0xd2, hex: "0000807f" } }), /gives raw bytes/);
  assert.throws(copy({ $binary: "00ff" }), /gives raw bytes/);
  assert.throws(() => parseBnzon(sublayerText([], { comment: { X: 1 } }).replace('"X"', '"__proto__"')), /has a field whose name/);
});

test("a rain of endless drops is refused, alone or as many", () => {
  assert.doesNotThrow(() => read({ operations: [block([RAIN])] }));
  assert.throws(() => read({ operations: [block([{ ...RAIN, scale: { X: 100_000, Y: 1, Z: 100_000 } }])] }), /drops fall, 20000000 at most/);
  assert.throws(
    () => read({ operations: [block(Array.from({ length: 30 }, () => ({ ...RAIN, interval: 0.0001, scale: { X: 10, Y: 1, Z: 10 } })))] }),
    /drops fall, 20000000 at most/,
  );
  assert.throws(() => read({ operations: [block(Array.from({ length: 1001 }, () => RAIN))] }), /1001 rains; 1000 at most/);
});

test("a piece larger than the memory is refused before it is made", () => {
  const huge = { center: [0, 0, 0], size: [50_000, 50_000, 50_000], rotation: [0, 0, 0] } as const;
  assert.throws(() => buildSolidPiece([{ form: "cube", effect: "write", material: "Rock_Type_00", ...huge }], 1), /samples .* at most/);
  assert.throws(
    () => buildShapedPiece([{ shape: "box", minimum: [-25_000, 0, 0], maximum: [25_000, 9000, 9000], material: "Rock_Type_00" }], 1),
    /samples .* at most/,
  );
  const small = buildSolidPiece([{ form: "cube", effect: "write", material: "Rock_Type_00", center: [0, 0, 0], size: [40, 40, 40], rotation: [0, 0, 0] }], 1);
  assert.throws(() => resamplePiece(small, 0.01), /samples .* at most/);
  assert.throws(() => growPiece(small, 5000), /samples .* at most/);
});

test("a mod that changes the game is risky, whatever it says", () => {
  assert.equal(isRiskyPatch(parseBnzon(racePatchText([], { risky: false }))), true);
  assert.equal(isRiskyPatch(read({ operations: [{ operation: "setDataValue", file: "Voxel/Any.byml", field: "a", isNew: true, value: { $i32: 1 } }] })), true);
});
