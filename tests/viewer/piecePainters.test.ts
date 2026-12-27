/**
 * The rains that change a piece of ground: the boxes of the pieces and of the rains, and the rains that fall on what
 * another one leaves.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { placedBox } from "../../core/geometry/affine.ts";
import type { DecorArea } from "../../core/voxel/rain/rainfallAreas.ts";
import { areaBox, paintersOf } from "../../editor/viewer/bake/piecePainters.ts";

const near = (x: number): DecorArea => ({ model: "AreaCubeCenter", center: [x, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });

test("a piece's box placed: stretched, turned, moved", () => {
  const box = placedBox({ low: [-1, 0, -2], high: [1, 1, 2] }, { position: [10, 0, 0], rotation: [0, 90, 0], scale: [2, 1, 1] });
  // The box is turned by 90 degrees, so its 4 m along Z go along X. Its 2 m along X are stretched to 4 m, and go along
  // Z.
  assert.deepEqual(box.low.map((value) => Math.round(value * 1000) / 1000), [8, 0, -2]);
  assert.deepEqual(box.high.map((value) => Math.round(value * 1000) / 1000), [12, 1, 2]);
});

test("a rain's area: a box 10 × Scale centred, a cylinder standing on its Translate", () => {
  assert.deepEqual(areaBox(near(0)), { low: [-5, 0, -5], high: [5, 10, 5] });
  const cylinder = areaBox({ model: "AreaCylinderBase", center: [0, 2, 0], rotation: [0, 0, 0], scale: [1, 1, 2] });
  assert.deepEqual(cylinder, { low: [-5, 2, -10], high: [5, 12, 10] });
});

test("the rains of a piece: near it, on its materials or on what another one leaves, in their order", () => {
  const piece = { low: [-2, 0, -2] as const, high: [2, 1, 2] as const };
  const candidates = [
    { rain: "soil on grass", area: near(0), target: "Grass_Type_00", material: "Soil_Type_00" },
    { rain: "grass on rock", area: near(3), target: "Rock_Type_00", material: "Grass_Type_00" },
    { rain: "far", area: near(100), target: "Rock_Type_00", material: "Grass_Type_00" },
    { rain: "sand on sand", area: near(0), target: "Sand_Type_00", material: "Sand_Type_01" },
    { rain: "on anything", area: near(0), target: null, material: null },
  ];
  assert.deepEqual(paintersOf(piece, ["Rock_Type_00"], candidates), ["soil on grass", "grass on rock", "on anything"]);
  assert.deepEqual(paintersOf(piece, ["Sand_Type_00"], candidates), ["sand on sand", "on anything"]);
});
