/**
 * Eraser pieces: placements as transforms, and the matter of an eraser taken away from a piece before meshing.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  affineOf,
  applyAffine,
  boundsOverlap,
  carveGrid,
  chainAffine,
  invertAffine,
  placedBounds,
  sampleDensity,
  type Placement,
} from "../../core/voxel/carve.ts";
import type { DensityGrid } from "../../core/voxel/voxelMesh.ts";
import type { Vector3 } from "../../core/voxel/voxelGrid.ts";

const AT_ORIGIN: Placement = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };

function close(actual: Vector3, expected: Vector3): void {
  actual.forEach((value, axis) => assert.ok(Math.abs(value - (expected[axis] ?? 0)) < 1e-9, `${actual.join()} ≠ ${expected.join()}`));
}

/** A grid of size³ samples, one unit apart from `origin`, inside where `inside` says. */
function gridOf(size: number, origin: Vector3, inside: (point: Vector3) => boolean): DensityGrid {
  const values = new Float32Array(size * size * size);
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        values[(z * size + y) * size + x] = inside([origin[0] + x, origin[1] + y, origin[2] + z]) ? 1 : 0;
      }
    }
  }
  return { size: [size, size, size], values, origin, step: 1 };
}

test("a placement turns X first, then Y, then Z, after its scale, then moves", () => {
  const matrix = affineOf({ position: [10, 0, 0], rotation: [0, 90, 0], scale: [2, 1, 1] });
  // (1, 0, 0) → scaled to (2, 0, 0) → turned 90° around Y to (0, 0, −2) → moved to (10, 0, −2).
  close(applyAffine(matrix, [1, 0, 0]), [10, 0, -2]);
  close(applyAffine(invertAffine(matrix), [10, 0, -2]), [1, 0, 0]);
  const both = affineOf({ position: [0, 0, 0], rotation: [90, 0, 90], scale: [1, 1, 1] });
  // Around X first: (0, 1, 0) → (0, 0, 1); then around Z: unchanged.
  close(applyAffine(both, [0, 1, 0]), [0, 0, 1]);
  const there = affineOf({ position: [1, 2, 3], rotation: [10, 20, 30], scale: [1, 2, 3] });
  close(applyAffine(chainAffine(there, invertAffine(there)), [4, 5, 6]), [4, 5, 6]);
});

test("a grid is read between its samples, and is empty outside", () => {
  const grid = gridOf(4, [0, 0, 0], (point) => point[0] >= 2);
  assert.equal(sampleDensity(grid, [1.5, 1, 1]), 0.5);
  assert.equal(sampleDensity(grid, [3, 3, 3]), 1);
  assert.equal(sampleDensity(grid, [10, 0, 0]), 0);
});

test("an eraser takes its matter away from the piece, where they overlap only", () => {
  const block = gridOf(9, [-4, -4, -4], () => true);
  const ball = gridOf(9, [-4, -4, -4], ([x, y, z]) => Math.hypot(x, y, z) <= 2);
  const carved = carveGrid(block, AT_ORIGIN, [{ grids: [ball], placement: AT_ORIGIN }]);
  assert.equal(sampleDensity(carved, [0, 0, 0]), 0, "the middle is dug");
  assert.equal(sampleDensity(carved, [4, 4, 4]), 1, "a corner stays");
  assert.equal(sampleDensity(block, [0, 0, 0]), 1, "the piece itself is not changed");
});

test("the eraser is read through both placements", () => {
  const block = gridOf(9, [-4, -4, -4], () => true);
  const ball = gridOf(5, [-2, -2, -2], ([x, y, z]) => Math.hypot(x, y, z) <= 1.5);
  const carved = carveGrid(block, { position: [100, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, [
    { grids: [ball], placement: { position: [103, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } },
  ]);
  assert.equal(sampleDensity(carved, [3, 0, 0]), 0, "dug where the eraser is, in the piece's own frame");
  assert.equal(sampleDensity(carved, [-3, 0, 0]), 1);
});

test("placed boxes tell which erasers can touch which pieces", () => {
  const grid = gridOf(3, [0, 0, 0], () => true);
  const here = placedBounds(grid, AT_ORIGIN);
  close(here.min, [0, 0, 0]);
  close(here.max, [2, 2, 2]);
  assert.ok(boundsOverlap(here, placedBounds(grid, { ...AT_ORIGIN, position: [1, 1, 1] })));
  assert.ok(!boundsOverlap(here, placedBounds(grid, { ...AT_ORIGIN, position: [5, 0, 0] })));
});
