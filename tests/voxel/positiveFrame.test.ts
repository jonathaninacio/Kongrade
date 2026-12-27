/**
 * A large piece whose box goes on both sides of its origin fits in no visibility box of the game. The patcher moves it
 * to the positive side of its own frame, and it stays at the same place in the map.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { affineOf, applyAffine } from "../../core/geometry/affine.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { chooseClippingSource, inPositiveFrame } from "../../core/voxel/files/clippingBox.ts";
import { makeGridAround, samplePosition } from "../../core/voxel/voxelGrid.ts";
import type { VoxelPiece } from "../../core/voxel/voxelPiece.ts";

const pieceOf = (low: Vector3, high: Vector3): VoxelPiece => ({ grid: makeGridAround({ low, high }, 1), cellsByMaterial: new Map() });

test("a centred big piece is moved into its positive frame and keeps its place in the map", () => {
  const piece = pieceOf([-83, -6, -87], [83, 105, 87]);
  assert.throws(() => chooseClippingSource(piece.grid.aabbMin, piece.grid.aabbMax), /fits in no visibility box/);
  const placement = { position: [108.018, -70.392, 44.801] as const, rotation: [0, -63.806, 0] as const, scale: [0.426, 0.426, 0.426] as const };
  const toWorld = affineOf({ position: [0, 0, 0], rotation: placement.rotation, scale: placement.scale });
  const fitted = inPositiveFrame(piece, placement.position, (point) => applyAffine(toWorld, point));
  assert.deepEqual(fitted.shift, [83, 6, 87]);
  assert.equal(chooseClippingSource(fitted.piece.grid.aabbMin, fitted.piece.grid.aabbMax), "ForestLevelParts146");
  assert.deepEqual(fitted.piece.grid.size, piece.grid.size);
  // Every sample is where it was in the map.
  const before = affineOf(placement);
  const after = affineOf({ ...placement, position: fitted.position });
  for (const [x, y, z] of [[0, 0, 0], [10, 20, 30], [piece.grid.size[0] - 1, piece.grid.size[1] - 1, piece.grid.size[2] - 1]] as const) {
    const was = applyAffine(before, samplePosition(piece.grid, x, y, z));
    const is = applyAffine(after, samplePosition(fitted.piece.grid, x, y, z));
    was.forEach((value, axis) => assert.ok(Math.abs(value - (is[axis] ?? NaN)) < 1e-6, `sample ${x},${y},${z} axis ${axis}: ${value} → ${is[axis]}`));
  }
});

test("a piece that a visibility box already holds is not moved", () => {
  const piece = pieceOf([-20, 0, -20], [20, 30, 20]);
  const fitted = inPositiveFrame(piece, [1, 2, 3], (point) => point);
  assert.equal(fitted.piece, piece);
  assert.deepEqual(fitted.position, [1, 2, 3]);
});

test("a piece too big for any box is given back as it is (the patcher then says why)", () => {
  const piece = pieceOf([-300, 0, -300], [300, 40, 300]);
  const fitted = inPositiveFrame(piece, [0, 0, 0], (point) => point);
  assert.throws(() => chooseClippingSource(fitted.piece.grid.aabbMin, fitted.piece.grid.aabbMax), /fits in no visibility box/);
});
