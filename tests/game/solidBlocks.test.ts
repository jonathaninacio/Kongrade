/** The blocks of voxels that end up with no cell: they are left out, because an empty piece crashes the game. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { samePoint } from "../support/inventedPatch.ts";
import { installedOnRace } from "../support/madeFiles.ts";
import { pieceNamed } from "../support/pieceOperations.ts";

const SMALLEST_CELLS =
  "left out: it is too small for its cells of 0.5 m, so it holds none of them. " +
  "Make it bigger (a ball 0.9 m across always holds a cell); cells of 0.5 m are the smallest.";
const SMALLER_CELLS_EXIST =
  "too small for its cells of 1 m, so it holds none of them. " +
  "Make it bigger (a ball 1.8 m across always holds a cell), or give it smaller cells.";

/** A ball that writes or erases rock. */
function ball(effect: "write" | "erase", size: number, center: number): JsonObject {
  return { form: "sphere", effect, center: samePoint(center), size: samePoint(size), rotation: samePoint(0), material: "Rock_Type_00" };
}

function block(name: string, cellSize: 0.5 | 1, solids: readonly JsonObject[]): JsonObject {
  return pieceNamed(name, {
    partsType: cellSize === 1 ? "MapObjDefault" : "MapObj50cm",
    solids: { solids, rotation: samePoint(0), scale: samePoint(1), cellSize, rainfalls: [] },
  });
}

/** What the install says of a block. */
const warningsOf = (made: PatchResult, name: string): string[] => made.warnings.filter((line) => line.includes(`voxel piece ${name} `));
const hasFilesOf = (made: PatchResult, name: string): boolean => [...made.files.keys()].some((path) => path.includes(name));

testOnGame("a block that is erased whole is left out, and the install says why", ({ romfs }) => {
  const made = installedOnRace([
    block("BnzErased", 1, [ball("write", 6, 5), ball("erase", 12, 5)]),
    block("BnzHollow", 1, [ball("write", 6, 5), ball("erase", 3, 5)]),
  ], romfs);
  const [reason = "", ...others] = warningsOf(made, "BnzErased");
  assert.match(reason, /left out: the blocks that erase take all of it away\.$/);
  assert.deepEqual(others, []);
  assert.ok(!hasFilesOf(made, "BnzErased"));
  assert.deepEqual(warningsOf(made, "BnzHollow"), []);
  assert.ok(hasFilesOf(made, "BnzHollow"));
});

testsOnGame("blocks as small as their cells", ({ romfs }) => {
  // The editor puts the origin of a piece 1 cm under its box. No cell of 0.5 m then has its centre in a ball of 0.55 m.
  const made = installedOnRace([
    block("BnzEye", 0.5, [ball("write", 0.55, 0.285)]),
    block("BnzButton", 0.5, [ball("write", 0.55, 0.285), ball("erase", 3, 0.285)]),
    block("BnzPebble", 1, [ball("write", 1, 0.51)]),
    block("BnzBall", 0.5, [ball("write", 0.9, 0.46)]),
  ], romfs);

  for (const { name, reason } of [
    { name: "BnzEye", reason: SMALLEST_CELLS },
    { name: "BnzButton", reason: SMALLEST_CELLS },
    { name: "BnzPebble", reason: SMALLER_CELLS_EXIST },
  ]) {
    test(`${name} is too small for its cells: it is left out, with the size it needs`, () => {
      const warnings = warningsOf(made, name);
      assert.equal(warnings.length, 1);
      assert.ok(warnings[0]?.endsWith(reason), warnings[0]);
      assert.ok(!hasFilesOf(made, name));
    });
  }

  test("a ball that holds a cell is made", () => {
    assert.deepEqual(warningsOf(made, "BnzBall"), []);
    assert.ok(hasFilesOf(made, "BnzBall"));
  });

  test("no reason speaks of erasing: these blocks were too small already", () => {
    assert.ok(!made.warnings.some((line) => line.includes("erase")));
  });
});
