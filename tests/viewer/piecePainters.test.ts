/**
 * The rains that paint a voxel piece (editor/viewer/piecePainters.ts): boxes placed and turned, rains near the piece that
 * land on its materials or on what another of them leaves.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { areaBox, paintersOf, placedPieceBox } from "../../editor/viewer/piecePainters.ts";
import type { DecorArea } from "../../core/voxel/rainfallAreas.ts";

const near = (x: number): DecorArea => ({ model: "AreaCubeCenter", center: [x, 5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });

test("a piece's box placed: stretched, turned, moved", () => {
  const box = placedPieceBox({ min: [-1, 0, -2], max: [1, 1, 2] }, { position: [10, 0, 0], rotation: [0, 90, 0], scale: [2, 1, 1] });
  // Turned a quarter around Y: its 2 m along Z lie along X, its X (stretched to 4 m) along Z.
  assert.deepEqual(box.min.map((value) => Math.round(value * 1000) / 1000), [8, 0, -2]);
  assert.deepEqual(box.max.map((value) => Math.round(value * 1000) / 1000), [12, 1, 2]);
});

test("a rain's area: a box 10 × Scale centred, a cylinder standing on its Translate", () => {
  assert.deepEqual(areaBox(near(0)), { min: [-5, 0, -5], max: [5, 10, 5] });
  const cylinder = areaBox({ model: "AreaCylinderBase", center: [0, 2, 0], rotation: [0, 0, 0], scale: [1, 1, 2] });
  assert.deepEqual(cylinder, { min: [-5, 2, -10], max: [5, 12, 10] });
});

test("the rains of a piece: near it, on its materials or on what another one leaves, in their order", () => {
  const piece = { min: [-2, 0, -2] as const, max: [2, 1, 2] as const };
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
