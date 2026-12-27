/**
 * Checks when a block is too small for its cells. The game only keeps a cell whose middle is inside the block.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { safeBallSize, writesHoldNoCell } from "../../core/voxel/solids/emptySolids.ts";
import type { Solid } from "../../core/voxel/solids/solidTypes.ts";

const CELL_SIZES = [0.5, 0.8, 1, 1.2, 1.5];

function ball(size: number, center: Vector3): Solid {
  return { form: "sphere", effect: "write", center, size: [size, size, size], rotation: [0, 0, 0], material: "Rock_Type_00" };
}

test("the safe size of a ball is √3 cells, rounded up to 10 cm", () => {
  assert.deepEqual(CELL_SIZES.map(safeBallSize), [0.9, 1.4, 1.8, 2.1, 2.7]);
});

test("a ball of the safe size holds a cell wherever it is", () => {
  for (const cellSize of CELL_SIZES) {
    for (const offset of [0, 0.13, 0.25, 0.37, 0.5]) {
      const center: Vector3 = [cellSize * (3 + offset), cellSize * (3 + offset / 2), cellSize * (3 + offset)];
      assert.equal(writesHoldNoCell([ball(safeBallSize(cellSize), center)], cellSize), false, `cells of ${cellSize} m, offset ${offset}`);
    }
  }
});

test("a ball that is a little smaller holds no cell when it is between eight of them", () => {
  for (const cellSize of CELL_SIZES) {
    const between = cellSize * 3.5;
    const small = Math.sqrt(3) * cellSize * 0.98;
    assert.equal(writesHoldNoCell([ball(small, [between, between, between])], cellSize), true, `cells of ${cellSize} m`);
  }
});
