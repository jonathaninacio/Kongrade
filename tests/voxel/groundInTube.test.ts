/**
 * Whether a piece has ground in the top of an exit tunnel (core/voxel/pieces/groundInTube.ts), once it is placed in the
 * map.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Placement } from "../../core/geometry/affine.ts";
import { hasGroundInTube } from "../../core/voxel/pieces/groundInTube.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import type { Solid } from "../../core/voxel/solids/solidTypes.ts";

const TUBE = { position: [100, -50, 20] as const, radius: 14, depth: 8 };
const straight = { rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
const solid = (form: Solid["form"], size: Solid["size"]): Solid => ({
  form,
  effect: "write",
  center: [0, 0, 0],
  size,
  rotation: [0, 0, 0],
  material: "Rock_Type_00",
});

test("ground in the hole is found where the piece stands: at its surface, off its middle, turned; beside, above or far below it is none", () => {
  const slab = buildSolidPiece([solid("cube", [40, 4, 40])], 1);
  const at = (x: number, y: number, z: number, more: Partial<Placement> = {}): boolean => hasGroundInTube(
    slab,
    { position: [x, y, z], ...straight, ...more },
    TUBE,
  );
  assert.ok(at(100, -52, 20), "its top at the opening");
  assert.ok(at(100, -57, 20), "a little deeper, the peg still stands over it");
  assert.ok(at(130, -52, 20), "only on one side of the hole");
  assert.equal(at(140, -52, 20), false, "beside it");
  assert.equal(at(100, -30, 20), false, "over it");
  assert.equal(at(100, -90, 20), false, "far below it");
  // A plate of 40 × 4 that stands on its edge, 30 m away. It is out of the hole until it is stretched.
  assert.equal(at(100, -52, 45, { rotation: [90, 0, 0] }), false);
  assert.ok(at(100, -52, 45, { rotation: [90, 0, 0], scale: [1, 8, 1] }));
  assert.equal(at(100, -52, 20, { scale: [0, 1, 1] }), false, "flattened to nothing");
});

test("a hollow tube around the hole is no ground in it, nor is a hole dug in the land", () => {
  const cylinder = { shape: "cylinder", centerX: 0, centerZ: 0, baseY: -60, height: 60, radius: 16.6, innerRadius: 15, material: "BaseRock_Type_00" } as const;
  assert.equal(hasGroundInTube(buildShapedPiece([cylinder], 0.8), { position: TUBE.position, ...straight }, TUBE), false);
  const dug = buildSolidPiece([solid("cube", [80, 20, 80]), { ...solid("cylinder", [32, 40, 32]), effect: "erase" }], 1);
  assert.equal(hasGroundInTube(dug, { position: [100, -60, 20], ...straight }, TUBE), false);
});
