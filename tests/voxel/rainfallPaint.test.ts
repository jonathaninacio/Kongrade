/** What a rain paints on a piece: its area, its edges, its bowls and its materials. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_CELL, FULL_CELL, type VoxelCells } from "../../core/formats/vgeob.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { withPieceMaterials } from "../../core/voxel/pieces/changePiece.ts";
import { resamplePiece } from "../../core/voxel/pieces/resamplePiece.ts";
import type { RainfallPaint } from "../../core/voxel/rain/rainfallAreas.ts";
import { paintRainfalls } from "../../core/voxel/rain/rainfallPaint.ts";
import { IDENTITY, indexAt, isInside, RAIN, slab } from "../support/rainedSlabs.ts";

test("a rain paints the top under its area to about half the shape's height, and nothing else", () => {
  const piece = slab();
  const { piece: painted, report } = paintRainfalls(piece, IDENTITY, [RAIN]);
  assert.ok(report.hits > 100, `${report.hits} hits`);
  const grass = painted.cellsByMaterial.get("Grass_Type_00");
  const rock = painted.cellsByMaterial.get("Rock_Type_00");
  // Under the area and near the top, it is grass and not rock.
  assert.ok(isInside(grass, indexAt(painted, [-4, -0.5, 0])));
  assert.ok(!isInside(rock, indexAt(painted, [-4, -0.5, 0])));
  // Deeper than the drop, it is rock.
  assert.ok(isInside(rock, indexAt(painted, [-4, -3, 0])));
  assert.ok(!isInside(grass, indexAt(painted, [-4, -3, 0])));
  // At x = 6, the rain is too far to reach the top. It is still rock.
  assert.ok(isInside(rock, indexAt(painted, [7, -0.5, 0])));
  assert.ok(!isInside(grass, indexAt(painted, [7, -0.5, 0])));
  // No drop reaches the bottom.
  assert.ok(isInside(rock, indexAt(painted, [-4, -5.5, 0])));
});

test("the same seed paints the same cells; a rain on a missing material changes nothing", () => {
  const first = paintRainfalls(slab(), IDENTITY, [RAIN]).piece.cellsByMaterial.get("Grass_Type_00");
  const second = paintRainfalls(slab(), IDENTITY, [RAIN]).piece.cellsByMaterial.get("Grass_Type_00");
  assert.deepEqual(first, second);
  const untouched = paintRainfalls(slab(), IDENTITY, [{ ...RAIN, target: "Soil_Type_00" }]).piece;
  assert.deepEqual([...untouched.cellsByMaterial.keys()], ["Rock_Type_00"]);
});

test("a placed piece is painted where the area falls on it in the map", () => {
  // The piece is moved by 100 m along X, and turned by 180° around Y. The area at 96 on the map is then over the
  // place 4 of the piece.
  const placement = { position: [100, 0, 0] as const, rotation: [0, 180, 0] as const, scale: [1, 1, 1] as const };
  const painted = paintRainfalls(slab(), placement, [{ ...RAIN, center: [96, 2, 0], scale: [0.4, 0.5, 0.4] }]).piece;
  const grass = painted.cellsByMaterial.get("Grass_Type_00");
  assert.ok(isInside(grass, indexAt(painted, [4, -0.5, 0])));
  assert.ok(!isInside(grass, indexAt(painted, [-4, -0.5, 0])));
});

test("a piece made again on coarser cells keeps its surface where it was, with far fewer cells near it", () => {
  const fine = slab();
  const coarse = resamplePiece(fine, 1);
  assert.equal(coarse.grid.cellSize, 1);
  const rock = coarse.cellsByMaterial.get("Rock_Type_00");
  // The samples are on whole metres. The top is at 0, the bottom at −6, and the sides at ±10. The test looks one
  // metre inside and one metre outside.
  for (const [point, inside] of [
    [[0, -1, 0], true], [[0, 1, 0], false], [[0, -5, 0], true], [[0, -7, 0], false],
    [[9, -3, 0], true], [[11, -3, 0], false], [[0, -3, -9], true],
  ] as const) {
    assert.equal(isInside(rock, indexAt(coarse, point)), inside, `${point.join(", ")}`);
  }
  // The sample on the top is at the surface. The one a metre under it is 1 m deep, which is −127 in a cell of 1 m.
  const onSurface = rock?.[indexAt(coarse, [0, 0, 0])] ?? 99;
  const under = rock?.[indexAt(coarse, [0, -1, 0])] ?? 99;
  assert.ok(Math.abs(onSurface) < 20, `on the surface ${onSurface}`);
  assert.ok(under === FULL_CELL || under < -100, `a metre under ${under}`);
  const explicit = (cells: VoxelCells | undefined) => [...(cells ?? [])].filter((cell) => cell !== FULL_CELL && cell !== EMPTY_CELL).length;
  assert.ok(explicit(rock) * 3 < explicit(fine.cellsByMaterial.get("Rock_Type_00")), "far fewer cells near the surface");
  // A rain can still change it.
  assert.ok(isInside(paintRainfalls(coarse, IDENTITY, [RAIN]).piece.cellsByMaterial.get("Grass_Type_00"), indexAt(coarse, [-4, -1, 0])));
});

test("a rain stops at the edge where the side is steeper than the limit", () => {
  // The area covers the edge of the slab, at x 10. The place is a metre under the top, and half a cell from the side.
  const edgeRain: RainfallPaint = { ...RAIN, center: [8, 2, 0], scale: [1, 0.5, 1], shapeHeightRandomRange: 0, shapeWidthRandomRange: 0 };
  const point = [9.5, -1, 0] as const;
  const limited = paintRainfalls(slab(), IDENTITY, [edgeRain], { maximumSlope: 80 }).piece;
  const unlimited = paintRainfalls(slab(), IDENTITY, [edgeRain], { maximumSlope: 180 }).piece;
  assert.ok(isInside(unlimited.cellsByMaterial.get("Grass_Type_00"), indexAt(unlimited, point)), "no limit: the paint runs down the wall");
  assert.ok(!isInside(limited.cellsByMaterial.get("Grass_Type_00"), indexAt(limited, point)), "80°: the wall stays stone");
  assert.ok(isInside(limited.cellsByMaterial.get("Rock_Type_00"), indexAt(limited, point)));
  // The top keeps its paint.
  assert.ok(isInside(limited.cellsByMaterial.get("Grass_Type_00"), indexAt(limited, [6, -0.5, 0])));
});

test("a rain on a cylinder paints inside its circle; a second rain paints on the first one's paint", () => {
  // The cylinder is at the height −1. It is 5 m high (Scale.Y 0.5) and has a radius of 4 (Scale 0.8). The drops start
  // at the height 4, inside its circle.
  const grass: RainfallPaint = {
    ...RAIN,
    model: "AreaCylinderBase",
    center: [0, -1, 0],
    scale: [0.8, 0.5, 0.8],
    shapeWidth: 2,
    shapeWidthRandomRange: 0,
    shapeHeightRandomRange: 0,
    intervalRandomRange: 0,
    interval: 0.5,
  };
  const soil: RainfallPaint = { ...grass, material: "Soil_Type_02", target: "Grass_Type_00", scale: [0.3, 0.5, 0.3], seed: "soil" };
  const painted = paintRainfalls(slab(), IDENTITY, [grass, soil]).piece;
  const at = (material: string, point: Vector3) =>
    isInside(painted.cellsByMaterial.get(material), indexAt(painted, point));
  // Soil is on top in the small circle, grass between the two circles, and rock outside the big one.
  assert.ok(at("Soil_Type_02", [0, -0.5, 0]));
  assert.ok(!at("Grass_Type_00", [0, -0.5, 0]));
  // The surface has only soil for 3 cells of 0.5 m. The grass starts lower, because it would show through otherwise.
  assert.ok(!at("Grass_Type_00", [0, -1, 0]));
  assert.ok(at("Soil_Type_02", [0, -1, 0]));
  assert.ok(at("Grass_Type_00", [3, -0.5, 0]));
  assert.ok(at("Rock_Type_00", [7, -0.5, 0]));
  // A cube of the same size would reach the corner (3.5, 3.5). The circle does not.
  assert.ok(!at("Grass_Type_00", [4.5, -0.5, 4.5]));
});

test("a digging rain wears one bowl, deepest at the centre, lined with its material, whatever was there", () => {
  // The drops are 1.5 m apart, and each one is only 1 m wide. One pit for each drop would leave ridges between them.
  // The top must go down by about a metre everywhere near the centre.
  const dig: RainfallPaint = {
    ...RAIN,
    model: "AreaCylinderBase",
    center: [0, -1, 0],
    scale: [0.4, 0.5, 0.4],
    material: "Soil_Type_00",
    shapeWidth: 2,
    shapeHeight: 2,
    shapeWidthRandomRange: 0,
    shapeHeightRandomRange: 0,
    interval: 1.5,
    intervalRandomRange: 0,
    digDepth: 1,
  };
  const painted = paintRainfalls(slab(), IDENTITY, [dig]).piece;
  const at = (material: string, point: Vector3) =>
    isInside(painted.cellsByMaterial.get(material), indexAt(painted, point));
  const solid = (point: Vector3) => [...painted.cellsByMaterial.keys()].some((material) => at(material, point));
  // At the centre, there is nothing down to half a metre. Then there is soil, and rock under it.
  for (const point of [[0, -0.5, 0], [1, -0.5, 0], [-1, -0.5, 0], [0, -0.5, 1], [0.5, -0.5, -1]] as const) {
    assert.ok(!solid(point), `dug at ${point.join(", ")}`);
  }
  assert.ok(at("Soil_Type_00", [0, -1.5, 0]), "lined with soil");
  assert.ok(!at("Rock_Type_00", [0, -1.5, 0]));
  assert.ok(at("Rock_Type_00", [0, -4, 0]), "rock deeper");
  // The hollow is a bowl. Close to the edge, 4 m from the centre, it is less than half a metre deep.
  assert.ok(solid([4, -0.5, 0]), "shallow near the edge");
  // Far outside the circle, the top is rock and did not change.
  assert.ok(at("Rock_Type_00", [8, -0.5, 0]));
});

test("a cylinder rains hardest at its centre: about half its drops fall, fewer towards its edge", () => {
  // A drop every 0.25 m over a circle of 4 m would give π × 4² / 0.25² ≈ 804 drops. A drop falls with the chance 1 −
  // ρ², so half of them fall. Of these, 7 in 16 are in the inner half of the circle.
  const rain: RainfallPaint = {
    ...RAIN,
    model: "AreaCylinderBase",
    center: [0, -1, 0],
    scale: [0.8, 0.5, 0.8],
    shapeWidth: 0.2,
    shapeHeight: 0.2,
    shapeWidthRandomRange: 0,
    shapeHeightRandomRange: 0,
    interval: 0.25,
    intervalRandomRange: 0,
  };
  const { hits } = paintRainfalls(slab(), IDENTITY, [rain]).report;
  const even = (Math.PI * 16) / 0.0625;
  assert.ok(hits > 0.4 * even && hits < 0.6 * even, `${hits} hits of about ${Math.round(even)}`);
});

test("a piece's material slots changed: renamed as they are, two joined into one where either is inside", () => {
  const rock = slab();
  const renamed = withPieceMaterials(rock, { Rock_Type_00: "Grass_Type_01" });
  assert.deepEqual([...renamed.cellsByMaterial.keys()], ["Grass_Type_01"]);
  assert.equal(renamed.cellsByMaterial.get("Grass_Type_01"), rock.cellsByMaterial.get("Rock_Type_00"));
  assert.equal(withPieceMaterials(rock, {}).cellsByMaterial.get("Rock_Type_00"), rock.cellsByMaterial.get("Rock_Type_00"));
  // The rain makes grass, then the grass and the rock become rock. So there is one material, everywhere in the slab.
  const painted = paintRainfalls(rock, IDENTITY, [RAIN]).piece;
  assert.equal(painted.cellsByMaterial.size, 2);
  const joined = withPieceMaterials(painted, { Grass_Type_00: "Rock_Type_00" });
  assert.deepEqual([...joined.cellsByMaterial.keys()], ["Rock_Type_00"]);
  const cells = joined.cellsByMaterial.get("Rock_Type_00");
  for (const point of [[-4, -1, 0], [5, -1, 0], [0, -3, 0]] as const) {
    assert.ok(isInside(cells, indexAt(joined, point)), `inside at ${point.join(", ")}`);
  }
  assert.ok(!isInside(cells, indexAt(joined, [0, 1, 0])));
});
