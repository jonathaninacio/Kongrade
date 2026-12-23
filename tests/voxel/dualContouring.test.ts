/**
 * Dual contouring: a block's vertex placed by the planes of its surface points.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { HermiteBlocks } from "../../core/voxel/dualContouring.ts";

const close = (actual: readonly number[] | null, expected: readonly number[]): void => {
  assert.ok(actual !== null);
  actual.forEach((value, axis) => assert.ok(Math.abs(value - (expected[axis] ?? 0)) < 1e-6, `${actual} ≠ ${expected}`));
};

test("the corner of a cube is kept sharp: the vertex sits on the corner, not on the points' average", () => {
  const blocks = new HermiteBlocks();
  // Three faces of a cube meeting at (1, 1, 1): points on each face, normals outwards.
  blocks.addPoint(7, [1, 0.2, 0.5], [1, 0, 0]);
  blocks.addPoint(7, [0.3, 1, 0.6], [0, 1, 0]);
  blocks.addPoint(7, [0.4, 0.7, 1], [0, 0, 1]);
  close(blocks.place(7, [0, 0, 0], [2, 2, 2]), [1, 1, 1]);
});

test("on a flat face the vertex stays at the points' average along the face", () => {
  const blocks = new HermiteBlocks();
  blocks.addPoint(0, [0.2, 0.5, 0.1], [0, 1, 0]);
  blocks.addPoint(0, [0.6, 0.5, 0.5], [0, 1, 0]);
  close(blocks.place(0, [0, 0, 0], [1, 1, 1]), [0.4, 0.5, 0.3]);
});

test("a vertex stays inside its block, and a block without points gives nothing", () => {
  const blocks = new HermiteBlocks();
  // Two nearly parallel planes that meet far away.
  blocks.addPoint(3, [0.5, 0.5, 0.5], [1, 0, 0]);
  blocks.addPoint(3, [0.5, 0.5, 0.5], [0.8, 0.6, 0]);
  const vertex = blocks.place(3, [0, 0, 0], [1, 1, 1]);
  assert.ok(vertex !== null && vertex.every((value) => value >= 0 && value <= 1));
  assert.equal(blocks.place(4, [0, 0, 0], [1, 1, 1]), null);
});
