/**
 * Checks the warnings about the Write blocks that have no ground left: the ones that other blocks erase, and the ones
 * that are too small for their cells.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { WrittenAddVoxelPiece } from "../../core/bnzon/writtenOperations.ts";
import { writeStl } from "../../core/formats/stl.ts";
import type { ExportCheck } from "../../editor/viewer/checks/exportCheckTypes.ts";
import { emptyBlockChecks } from "../../editor/viewer/checks/packageBlocks.ts";
import { inventedBlock, inventedPatch, inventedSolid } from "../support/inventedPatch.ts";

function checksOf(blocks: readonly WrittenAddVoxelPiece[], assets: ReadonlyMap<string, Uint8Array> = new Map()): ExportCheck[] {
  return emptyBlockChecks({ patchText: inventedPatch(blocks), assets });
}

test("a block that other blocks erase entirely has a warning, and a block that they only cut has none", () => {
  const block = inventedSolid("write", 5, 5);
  const checks = checksOf([
    inventedBlock("p1", "Pearl", [block, inventedSolid("erase", 14, 5)]),
    inventedBlock("p2", "Hollow", [block, inventedSolid("erase", 3, 5)]),
    inventedBlock("p3", "Whole", [block]),
    // Each of the two cuts leaves some ground, but not both together.
    inventedBlock("p4", "Halves", [block, inventedSolid("erase", 7, 4), inventedSolid("erase", 7, 6)]),
    inventedBlock("p5", "Thin skin", [block, inventedSolid("erase", 4, 5)]),
    // A Dig block only digs its own material.
    inventedBlock("p6", "Other material", [block, inventedSolid("dig", 14, 5, { material: "Sand_Type_00" })]),
  ]);
  assert.deepEqual(checks, [
    { kind: "erasedBlock", level: "warning", id: "p1", label: "Pearl" },
    { kind: "erasedBlock", level: "warning", id: "p4", label: "Halves" },
  ]);
});

test("a block that is too small for its cells has a warning of its own", () => {
  // The export puts the lowest corner of a block 1 cm above the corner of a cell. So the middle of a block of 0.55 m is
  // at 0.285 m.
  const small = inventedSolid("write", 0.55, 0.285);
  const checks = checksOf([
    inventedBlock("eye", "Eye", [small]),
    inventedBlock("centred", "Eye in the middle of a cell", [inventedSolid("write", 0.55, 0.5)]),
    // The Erase block covers it, but its size is the first thing to correct.
    inventedBlock("button", "Button", [small, inventedSolid("erase", 3, 0.285)]),
    inventedBlock("ball", "Ball of the safe size", [inventedSolid("write", 0.9, 0.25)]),
    inventedBlock("pebble", "Pebble", [inventedSolid("write", 1, 0.51)], 1),
  ]);
  assert.deepEqual(checks, [
    { kind: "tooSmallBlock", level: "warning", id: "eye", label: "Eye", cellSize: 0.5, safeSize: 0.9, smallestCells: true },
    { kind: "tooSmallBlock", level: "warning", id: "button", label: "Button", cellSize: 0.5, safeSize: 0.9, smallestCells: true },
    { kind: "tooSmallBlock", level: "warning", id: "pebble", label: "Pebble", cellSize: 1, safeSize: 1.8, smallestCells: false },
  ]);
});

test("a block with the shape of a model can be too small too", () => {
  const model = [{ file: "cube.stl", material: "Rock_Type_00" }];
  const modelBlock = (id: string, size: number): WrittenAddVoxelPiece => inventedBlock(id, id, [
    inventedSolid("write", size, size / 2 + 0.01, { form: "model", model }),
  ]);
  const checks = checksOf([modelBlock("Dice", 0.4), modelBlock("Crate", 3)], new Map([["cube.stl", writeStl(cubeTriangles())]]));
  assert.deepEqual(checks, [{ kind: "tooSmallBlock", level: "warning", id: "Dice", label: "Dice", cellSize: 0.5, safeSize: 0.9, smallestCells: true }]);
});

/** A cube of 1 m around the origin. Its faces are turned outwards. */
function cubeTriangles(): Float32Array {
  // The bits of the number of a corner say on which side it is, on each axis.
  const corner = (index: number): number[] => [index & 1 ? 0.5 : -0.5, index & 2 ? 0.5 : -0.5, index & 4 ? 0.5 : -0.5];
  const faces = [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ] as const;
  return new Float32Array(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap(corner)));
}
