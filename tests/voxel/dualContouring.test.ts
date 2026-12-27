/** The planes of the points of the surface give the place of the vertex of a block ("dual contouring"). */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { SurfacePlanes } from "../../core/voxel/mesh/SurfacePlanes.ts";

const close = (actual: Vector3 | undefined, expected: readonly number[]): void => {
  assert.ok(actual !== undefined);
  actual.forEach((value, axis) => assert.ok(Math.abs(value - (expected[axis] ?? 0)) < 1e-6, `${actual} ≠ ${expected}`));
};

test("the corner of a cube is kept sharp: the vertex sits on the corner, not on the points' average", () => {
  const blocks = new SurfacePlanes();
  // Three faces of a cube meet at (1, 1, 1). Each point is on a face, and its normal goes out of the cube.
  blocks.addPlane(7, [1, 0.2, 0.5], [1, 0, 0]);
  blocks.addPlane(7, [0.3, 1, 0.6], [0, 1, 0]);
  blocks.addPlane(7, [0.4, 0.7, 1], [0, 0, 1]);
  close(blocks.meetingPoint(7, { low: [0, 0, 0], high: [2, 2, 2] }), [1, 1, 1]);
});

test("on a flat face the vertex stays at the points' average along the face", () => {
  const blocks = new SurfacePlanes();
  blocks.addPlane(0, [0.2, 0.5, 0.1], [0, 1, 0]);
  blocks.addPlane(0, [0.6, 0.5, 0.5], [0, 1, 0]);
  close(blocks.meetingPoint(0, { low: [0, 0, 0], high: [1, 1, 1] }), [0.4, 0.5, 0.3]);
});

test("a vertex stays inside its block, and a block without points gives nothing", () => {
  const blocks = new SurfacePlanes();
  // Two planes that are almost parallel, and meet far away.
  blocks.addPlane(3, [0.5, 0.5, 0.5], [1, 0, 0]);
  blocks.addPlane(3, [0.5, 0.5, 0.5], [0.8, 0.6, 0]);
  const vertex = blocks.meetingPoint(3, { low: [0, 0, 0], high: [1, 1, 1] });
  assert.ok(vertex !== undefined && vertex.every((value) => value >= 0 && value <= 1));
  assert.equal(blocks.meetingPoint(4, { low: [0, 0, 0], high: [1, 1, 1] }), undefined);
});
