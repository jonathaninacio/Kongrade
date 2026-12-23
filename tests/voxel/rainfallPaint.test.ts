/**
 * Shape rains painted on a piece at install (core/voxel/rainfallPaint.ts), on a small slab made here: the top becomes
 * the rain's material to about the shape's depth, the underside and the outside of the area stay as they were.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { cellsFromSignedDistance, EMPTY_CELL, FULL_CELL, type VoxelCells } from "../../core/formats/vgeob.ts";
import { dropsOfRainElsewhere, paintRainfalls, resamplePiece, withPieceMaterials, type RainfallPaint } from "../../core/voxel/rainfallPaint.ts";
import { ANY_MATERIAL } from "../../core/voxel/rainfallAreas.ts";
import type { ShapedPiece } from "../../core/voxel/shapes.ts";
import { cellCountOf, makeGridAround, samplePosition } from "../../core/voxel/voxelGrid.ts";

/** A slab of rock 20 × 6 × 20 m (y −6..0), cells of 0.5 m. */
function slab(): ShapedPiece {
  const grid = makeGridAround([-10, -6, -10], [10, 0, 10], 0.5);
  const count = cellCountOf(grid);
  const distances = new Float64Array(count);
  const [sizeX, sizeY] = grid.size;
  for (let index = 0; index < count; index++) {
    const x = index % sizeX;
    const y = Math.floor(index / sizeX) % sizeY;
    const z = Math.floor(index / (sizeX * sizeY));
    const [px, py, pz] = samplePosition(grid, x, y, z);
    distances[index] = Math.max(Math.abs(px) - 10, py, -6 - py, Math.abs(pz) - 10);
  }
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(distances, 0.5)]]) };
}

function isInside(cells: VoxelCells | undefined, index: number): boolean {
  const cell = cells?.[index] ?? EMPTY_CELL;
  return cell === FULL_CELL || (cell !== EMPTY_CELL && cell < 0);
}

/** The index of the sample nearest a point of the slab. */
function indexAt(piece: ShapedPiece, point: readonly [number, number, number]): number {
  const { grid } = piece;
  const [x, y, z] = point.map((value, axis) => Math.round((value - grid.aabbMin[axis as 0 | 1 | 2]) / grid.cellSize + 2));
  return x! + grid.size[0] * (y! + grid.size[1] * z!);
}

const RAIN: RainfallPaint = {
  model: "AreaCubeCenter",
  center: [-4, 2, 0],
  rotation: [0, 0, 0],
  scale: [1, 0.5, 1.6], // 10 × 5 × 16 m, x −9..1, y −0.5..4.5
  material: "Grass_Type_00",
  target: "Rock_Type_00",
  shapeWidth: 6,
  shapeHeight: 2.5,
  shapeWidthRandomRange: 1,
  shapeHeightRandomRange: 1,
  interval: 1,
  intervalRandomRange: 1,
  seed: "test",
};

const IDENTITY = { position: [0, 0, 0] as const, rotation: [0, 0, 0] as const, scale: [1, 1, 1] as const };

test("a rain paints the top under its area to about half the shape's height, and nothing else", () => {
  const piece = slab();
  const { piece: painted, report } = paintRainfalls(piece, IDENTITY, [RAIN]);
  assert.ok(report.hits > 100, `${report.hits} hits`);
  const grass = painted.cellsByMaterial.get("Grass_Type_00");
  const rock = painted.cellsByMaterial.get("Rock_Type_00");
  // Under the area, near the top: grass, not rock.
  assert.ok(isInside(grass, indexAt(painted, [-4, -0.5, 0])));
  assert.ok(!isInside(rock, indexAt(painted, [-4, -0.5, 0])));
  // Deeper than the shape: rock.
  assert.ok(isInside(rock, indexAt(painted, [-4, -3, 0])));
  assert.ok(!isInside(grass, indexAt(painted, [-4, -3, 0])));
  // Outside the area (x 6, more than a shape away from its edge at 1): rock on top.
  assert.ok(isInside(rock, indexAt(painted, [7, -0.5, 0])));
  assert.ok(!isInside(grass, indexAt(painted, [7, -0.5, 0])));
  // The underside is never reached by a drop.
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
  // The piece moved 100 m along X and turned 180° about Y: the area at map x 96 covers its local x 4.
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
  // The samples fall on whole metres: the top at y 0, the bottom at −6, the sides at ±10, one metre in and out.
  for (const [point, inside] of [
    [[0, -1, 0], true], [[0, 1, 0], false], [[0, -5, 0], true], [[0, -7, 0], false],
    [[9, -3, 0], true], [[11, -3, 0], false], [[0, -3, -9], true],
  ] as const) {
    assert.equal(isInside(rock, indexAt(coarse, point)), inside, `${point.join(", ")}`);
  }
  // The sample on the top holds about 0; the one a metre under it about −1 m (−127 on the byte scale of a 1 m cell).
  const onSurface = rock?.[indexAt(coarse, [0, 0, 0])] ?? 99;
  const under = rock?.[indexAt(coarse, [0, -1, 0])] ?? 99;
  assert.ok(Math.abs(onSurface) < 20, `on the surface ${onSurface}`);
  assert.ok(under === FULL_CELL || under < -100, `a metre under ${under}`);
  const explicit = (cells: VoxelCells | undefined) => [...(cells ?? [])].filter((cell) => cell !== FULL_CELL && cell !== EMPTY_CELL).length;
  assert.ok(explicit(rock) * 3 < explicit(fine.cellsByMaterial.get("Rock_Type_00")), "far fewer cells near the surface");
  // And it can still be painted.
  assert.ok(isInside(paintRainfalls(coarse, IDENTITY, [RAIN]).piece.cellsByMaterial.get("Grass_Type_00"), indexAt(coarse, [-4, -1, 0])));
});

test("a rain stops at the edge where the side is steeper than the limit", () => {
  // The area covers the slab's edge at x 10: under the top, half a cell in from the wall, a metre down.
  const edgeRain: RainfallPaint = { ...RAIN, center: [8, 2, 0], scale: [1, 0.5, 1], shapeHeightRandomRange: 0, shapeWidthRandomRange: 0 };
  const point = [9.5, -1, 0] as const;
  const limited = paintRainfalls(slab(), IDENTITY, [edgeRain], 80).piece;
  const unlimited = paintRainfalls(slab(), IDENTITY, [edgeRain], 180).piece;
  assert.ok(isInside(unlimited.cellsByMaterial.get("Grass_Type_00"), indexAt(unlimited, point)), "no limit: the paint runs down the wall");
  assert.ok(!isInside(limited.cellsByMaterial.get("Grass_Type_00"), indexAt(limited, point)), "80°: the wall stays stone");
  assert.ok(isInside(limited.cellsByMaterial.get("Rock_Type_00"), indexAt(limited, point)));
  // The top keeps its paint.
  assert.ok(isInside(limited.cellsByMaterial.get("Grass_Type_00"), indexAt(limited, [6, -0.5, 0])));
});

test("a rain on a cylinder paints inside its circle; a second rain paints on the first one's paint", () => {
  // The cylinder stands at y −1, 5 m high (Scale.Y 0.5), radius 4 (Scale 0.8): drops from y 4 inside the circle.
  const grass: RainfallPaint = { ...RAIN, model: "AreaCylinderBase", center: [0, -1, 0], scale: [0.8, 0.5, 0.8], shapeWidth: 2, shapeWidthRandomRange: 0, shapeHeightRandomRange: 0, intervalRandomRange: 0, interval: 0.5 };
  const soil: RainfallPaint = { ...grass, material: "Soil_Type_02", target: "Grass_Type_00", scale: [0.3, 0.5, 0.3], seed: "soil" };
  const painted = paintRainfalls(slab(), IDENTITY, [grass, soil]).piece;
  const at = (material: string, point: readonly [number, number, number]) =>
    isInside(painted.cellsByMaterial.get(material), indexAt(painted, point));
  // Inside the small circle: soil on top; between the circles: grass; well outside the big circle: rock.
  assert.ok(at("Soil_Type_02", [0, -0.5, 0]));
  assert.ok(!at("Grass_Type_00", [0, -0.5, 0]));
  // The surface's skin (3 cells of 0.5 m) is the soil's only: the grass under it starts lower, or it would show through.
  assert.ok(!at("Grass_Type_00", [0, -1, 0]));
  assert.ok(at("Soil_Type_02", [0, -1, 0]));
  assert.ok(at("Grass_Type_00", [3, -0.5, 0]));
  assert.ok(at("Rock_Type_00", [7, -0.5, 0]));
  // A cube of the same size would reach the corner (3.5, 3.5): the circle does not drop there.
  assert.ok(!at("Grass_Type_00", [4.5, -0.5, 4.5]));
});

test("a digging rain wears one bowl, deepest at the centre, lined with its material, whatever was there", () => {
  // Drops every 1.5 m (more than their 1 m half width: one pit per drop would leave ridges between them) over a 4 m
  // circle at the slab's centre, digging 1 m: the top goes down by about a metre everywhere near the centre.
  const dig: RainfallPaint = { ...RAIN, model: "AreaCylinderBase", center: [0, -1, 0], scale: [0.4, 0.5, 0.4], material: "Soil_Type_00", shapeWidth: 2, shapeHeight: 2, shapeWidthRandomRange: 0, shapeHeightRandomRange: 0, interval: 1.5, intervalRandomRange: 0, digDepth: 1 };
  const painted = paintRainfalls(slab(), IDENTITY, [dig]).piece;
  const at = (material: string, point: readonly [number, number, number]) =>
    isInside(painted.cellsByMaterial.get(material), indexAt(painted, point));
  const solid = (point: readonly [number, number, number]) => [...painted.cellsByMaterial.keys()].some((material) => at(material, point));
  // At the centre: empty half a metre down, soil under the hollow's bottom, rock deeper.
  for (const point of [[0, -0.5, 0], [1, -0.5, 0], [-1, -0.5, 0], [0, -0.5, 1], [0.5, -0.5, -1]] as const) {
    assert.ok(!solid(point), `dug at ${point.join(", ")}`);
  }
  assert.ok(at("Soil_Type_00", [0, -1.5, 0]), "lined with soil");
  assert.ok(!at("Rock_Type_00", [0, -1.5, 0]));
  assert.ok(at("Rock_Type_00", [0, -4, 0]), "rock deeper");
  // A bowl: shallower towards the circle's edge (4 m from the centre: less than half a metre deep).
  assert.ok(solid([4, -0.5, 0]), "shallow near the edge");
  // Well outside the circle the top is untouched rock.
  assert.ok(at("Rock_Type_00", [8, -0.5, 0]));
});

test("a cylinder rains hardest at its centre: about half its drops fall, fewer towards its edge", () => {
  // Drops every 0.25 m, no jitter, over a circle of 4 m: an even rain would hit about π × 4² / 0.25² ≈ 804 times; with
  // the chance 1 − ρ², half of that (∫ (1 − ρ²) 2ρ dρ = 1/2), and within half the radius 7/16 of the drops.
  const rain: RainfallPaint = { ...RAIN, model: "AreaCylinderBase", center: [0, -1, 0], scale: [0.8, 0.5, 0.8], shapeWidth: 0.2, shapeHeight: 0.2, shapeWidthRandomRange: 0, shapeHeightRandomRange: 0, interval: 0.25, intervalRandomRange: 0 };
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
  // The rain's grass, then grass and rock joined into rock: one material, inside wherever the slab was.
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

test("a rain laid on top adds a coat above the surface and leaves the rock whole (seen in game)", () => {
  const piece = slab();
  const { piece: coated, report } = paintRainfalls(piece, IDENTITY, [{ ...RAIN, material: "FreshSnow_Type_00", onTop: true }]);
  assert.ok(report.hits > 0);
  // The box grew on every side, so that the coat is not in the margin.
  assert.ok(coated.grid.aabbMax[1] > piece.grid.aabbMax[1] && coated.grid.aabbMin[1] < piece.grid.aabbMin[1]);
  const rockBefore = piece.cellsByMaterial.get("Rock_Type_00");
  const rockAfter = coated.cellsByMaterial.get("Rock_Type_00");
  const snow = coated.cellsByMaterial.get("FreshSnow_Type_00");
  assert.ok(snow !== undefined);
  // The rock is the same everywhere (under the coat and outside the area).
  for (const point of [[-4, -0.25, 0], [-4, -1, 3], [6, -0.25, 0], [-4, -5.75, 0]] as const) {
    assert.equal(isInside(rockAfter, indexAt(coated, point)), isInside(rockBefore, indexAt(piece, point)), `rock at ${point.join(", ")}`);
  }
  // Snow above the top under the area (the shapes are 2.5 ± 0.5 m high: a coat up to about 1.25 m), none in the rock,
  // none outside the area.
  assert.ok(isInside(snow, indexAt(coated, [-4, 0.5, 0])), "snow just above the top");
  assert.ok(!isInside(snow, indexAt(coated, [-4, -0.5, 0])), "no snow in the rock");
  assert.ok(!isInside(snow, indexAt(coated, [-4, 2.5, 0])), "no snow far above");
  assert.ok(!isInside(snow, indexAt(coated, [6, 0.5, 0])), "no snow outside the area");
});

/** The slab, its half x < 0 rock, its half x ≥ 0 soil. */
function twoMaterialSlab(): ShapedPiece {
  const piece = slab();
  const rock = piece.cellsByMaterial.get("Rock_Type_00")!;
  const { grid } = piece;
  const [sizeX] = grid.size;
  const left = new Int16Array(rock.length).fill(EMPTY_CELL);
  const right = new Int16Array(rock.length).fill(EMPTY_CELL);
  for (let index = 0; index < rock.length; index++) {
    const [x] = samplePosition(grid, index % sizeX, 0, 0);
    (x < 0 ? left : right)[index] = rock[index] ?? EMPTY_CELL;
  }
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", left], ["Soil_Type_00", right]]) };
}

test("a rain on any material paints every material under it; one on rock paints the rock only", () => {
  const wide: RainfallPaint = { ...RAIN, center: [0, 2, 0], scale: [1.6, 0.5, 1.6], shapeWidthRandomRange: 0, shapeHeightRandomRange: 0 };
  const any = paintRainfalls(twoMaterialSlab(), IDENTITY, [{ ...wide, target: ANY_MATERIAL }]).piece;
  const rockOnly = paintRainfalls(twoMaterialSlab(), IDENTITY, [wide]).piece;
  const at = (piece: ShapedPiece, material: string, point: readonly [number, number, number]) => isInside(piece.cellsByMaterial.get(material), indexAt(piece, point));
  assert.ok(at(any, "Grass_Type_00", [-3, -0.5, 0]) && at(any, "Grass_Type_00", [3, -0.5, 0]), "any: grass on the rock and on the soil");
  assert.ok(!at(any, "Soil_Type_00", [3, -0.5, 0]));
  assert.ok(at(rockOnly, "Grass_Type_00", [-3, -0.5, 0]), "rock only: grass on the rock");
  assert.ok(at(rockOnly, "Soil_Type_00", [3, -0.5, 0]) && !at(rockOnly, "Grass_Type_00", [3, -0.5, 0]), "rock only: the soil stays");
});

test("a rain's own slope limit is the painter's limit for it", () => {
  const edgeRain: RainfallPaint = { ...RAIN, center: [8, 2, 0], scale: [1, 0.5, 1], shapeHeightRandomRange: 0, shapeWidthRandomRange: 0 };
  const point = [9.5, -1, 0] as const;
  const own = paintRainfalls(slab(), IDENTITY, [{ ...edgeRain, slopeLimit: 80 }], 180).piece;
  assert.ok(!isInside(own.cellsByMaterial.get("Grass_Type_00"), indexAt(own, point)), "80° of its own: the wall stays stone");
});

test("two coats laid on top stack: the second, on the first's material, lies above it, in a box grown for both", () => {
  const thick: RainfallPaint = { ...RAIN, material: "Snow_Type_00", target: ANY_MATERIAL, onTop: true, shapeWidthRandomRange: 0, shapeHeightRandomRange: 0, intervalRandomRange: 0, interval: 0.5, shapeHeight: 2 };
  const petals: RainfallPaint = { ...thick, material: "FreshSnow_Type_00", target: "Snow_Type_00", seed: "petals" };
  const piece = slab();
  const { piece: coated } = paintRainfalls(piece, IDENTITY, [thick, petals]);
  // Room for both coats (1 m each): the box reaches at least 2 m above the slab's top.
  assert.ok(coated.grid.aabbMax[1] >= piece.grid.aabbMax[1] + 2);
  const at = (material: string, point: readonly [number, number, number]) => isInside(coated.cellsByMaterial.get(material), indexAt(coated, point));
  assert.ok(at("Snow_Type_00", [-4, 0.5, 0]), "snow on the rock");
  assert.ok(at("FreshSnow_Type_00", [-4, 1.5, 0]), "petals on the snow");
  assert.ok(!at("FreshSnow_Type_00", [-4, 0.25, 0]), "no petals in the snow");
  assert.ok(at("Rock_Type_00", [-4, -0.5, 0]), "the rock stays");
});

test("a rain that falls elsewhere is skipped, and leaves the piece as it was; one whose drops may reach it is not", () => {
  const piece = slab();
  const { grid } = piece;
  assert.equal(dropsOfRainElsewhere(grid, IDENTITY, RAIN), null);
  // 500 m aside; then just under the slab, and high over it (the drops stop at the area's base).
  const aside: RainfallPaint = { ...RAIN, center: [500, 2, 0] };
  assert.equal(dropsOfRainElsewhere(grid, IDENTITY, aside), 160);
  assert.notEqual(dropsOfRainElsewhere(grid, IDENTITY, { ...RAIN, center: [-4, -40, 0] }), null);
  assert.notEqual(dropsOfRainElsewhere(grid, IDENTITY, { ...RAIN, center: [-4, 40, 0] }), null);
  // Its area's edge is 0.2 m beside the slab: a drop may wander onto it.
  assert.equal(dropsOfRainElsewhere(grid, IDENTITY, { ...RAIN, center: [15.2, 2, 0] }), null);
  // The same area turned a quarter: 16 m along X now, and it reaches the slab.
  assert.equal(dropsOfRainElsewhere(grid, IDENTITY, { ...RAIN, center: [17, 2, 0], rotation: [0, 90, 0] }), null);
  const { piece: after, report } = paintRainfalls(piece, IDENTITY, [aside]);
  assert.deepEqual(report, { drops: 160, hits: 0 });
  assert.deepEqual([...after.cellsByMaterial.keys()], ["Rock_Type_00"]);
  assert.deepEqual(after.cellsByMaterial.get("Rock_Type_00"), piece.cellsByMaterial.get("Rock_Type_00"));
  // Beside a rain that does fall on it, it changes nothing.
  assert.deepEqual(paintRainfalls(piece, IDENTITY, [aside, RAIN]).piece, paintRainfalls(piece, IDENTITY, [RAIN]).piece);
});

/** The slab with a deep hole dug in its middle and a ball beside it, so that drops meet more than a flat top. */
function roughPiece(): ShapedPiece {
  const grid = makeGridAround([-10, -6, -10], [10, 6, 10], 0.8);
  const distances = new Float64Array(cellCountOf(grid));
  const [sizeX, sizeY] = grid.size;
  for (let index = 0; index < distances.length; index++) {
    const [px, py, pz] = samplePosition(grid, index % sizeX, Math.floor(index / sizeX) % sizeY, Math.floor(index / (sizeX * sizeY)));
    const land = Math.max(Math.abs(px) - 10, py, -6 - py, Math.abs(pz) - 10, 3 - Math.hypot(px, py, pz));
    distances[index] = Math.min(land, Math.hypot(px - 6, py - 3, pz + 5) - 2.5);
  }
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(distances, 0.8)]]) };
}

/** Rock to the very edge of its samples, on every side: a drop skipped by half a step too much would miss it. */
function fullPiece(): ShapedPiece {
  const grid = makeGridAround([-10, -6, -10], [10, 0, 10], 0.8);
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(new Float64Array(cellCountOf(grid)).fill(-2), 0.8)]]) };
}

test("skipping the empty air around a piece changes nothing: the same drops, the same voxels as when every drop falls through it all", () => {
  // Rains far wider and higher than the piece (most drops beside it), of every kind, on a piece placed in every way.
  const wide: RainfallPaint = { ...RAIN, center: [3, 20, -2], scale: [6, 6, 5], interval: 1.3 };
  const rains: Record<string, RainfallPaint> = {
    wide,
    "in the piece": { ...RAIN, center: [0, -3, 0], scale: [3, 0.5, 3] },
    "from just over it": { ...RAIN, center: [2, 0.1, 1], scale: [2.5, 1.3, 2.5] },
    "stopping over it": { ...wide, center: [0, 31, 0], scale: [6, 4.9, 6] },
    turned: { ...wide, rotation: [20, 35, -10] },
    cylinder: { ...wide, model: "AreaCylinderBase", center: [0, -4, 0], scale: [4, 3, 4] },
    "laid on top": { ...wide, material: "Snow_Type_00", onTop: true },
    digging: { ...wide, target: ANY_MATERIAL, digDepth: 1.5 },
  };
  const placements = {
    "as made": IDENTITY,
    "far away and turned": { position: [120.3, -210.7, -45.4] as const, rotation: [12, 77, -31] as const, scale: [1, 1, 1] as const },
    "upside down": { position: [5, 3, -8] as const, rotation: [180, 20, 0] as const, scale: [1, 1, 1] as const },
    stretched: { position: [-14, 2, 9] as const, rotation: [0, 45, 5] as const, scale: [1.6, 0.7, 2.2] as const },
  };
  const [rough, full] = [roughPiece(), fullPiece()];
  const cases = [
    ...Object.entries(placements).map(([place, placement]) => ({ piece: rough, place, placement })),
    { piece: full, place: "full, as made", placement: placements["as made"] },
    { piece: full, place: "full, turned", placement: placements["far away and turned"] },
  ];
  let painted = 0;
  for (const { piece, place, placement } of cases) {
    for (const [kind, rain] of Object.entries(rains)) {
      const over = { ...rain, center: rain.center.map((value, axis) => value + placement.position[axis as 0 | 1 | 2]) as [number, number, number] };
      const list = [over, { ...over, seed: "second", material: "Soil_Type_00", target: ANY_MATERIAL, scale: [2, 6, 2] as const }];
      const skipping = paintRainfalls(piece, placement, list);
      const falling = paintRainfalls(piece, placement, list, undefined, undefined, false);
      assert.deepEqual([skipping.report, skipping.piece.grid], [falling.report, falling.piece.grid], `${kind}, ${place}`);
      assert.deepEqual([...skipping.piece.cellsByMaterial.keys()], [...falling.piece.cellsByMaterial.keys()], `${kind}, ${place}`);
      for (const [material, cells] of falling.piece.cellsByMaterial) {
        const same = Buffer.from(cells.buffer).equals(Buffer.from(skipping.piece.cellsByMaterial.get(material)!.buffer));
        assert.ok(same, `${kind}, ${place}: ${material}`);
      }
      painted += skipping.report.hits > 0 ? 1 : 0;
    }
  }
  assert.ok(painted >= 36, `the rains must fall on the piece for this to compare anything (${painted} did)`);
});
