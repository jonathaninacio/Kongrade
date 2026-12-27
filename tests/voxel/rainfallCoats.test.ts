/** The rains laid on top of a piece, the rains on one material or on all, and the rains that miss. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { cellsFromSignedDistance, EMPTY_CELL } from "../../core/formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import { dropCount, fallsElsewhere } from "../../core/voxel/rain/rainDrops.ts";
import { ANY_MATERIAL, type RainfallPaint } from "../../core/voxel/rain/rainfallAreas.ts";
import { paintRainfalls } from "../../core/voxel/rain/rainfallPaint.ts";
import { cellCountOf, makeGridAround, samplePosition } from "../../core/voxel/voxelGrid.ts";
import type { VoxelPiece } from "../../core/voxel/voxelPiece.ts";
import { present } from "../support/present.ts";
import { IDENTITY, indexAt, isInside, RAIN, slab } from "../support/rainedSlabs.ts";

test("a rain laid on top adds a coat above the surface and leaves the rock whole", () => {
  const piece = slab();
  const { piece: coated, report } = paintRainfalls(piece, IDENTITY, [{ ...RAIN, material: "FreshSnow_Type_00", onTop: true }]);
  assert.ok(report.hits > 0);
  // The box is larger on each side, so the coat is not in its margin.
  assert.ok(coated.grid.aabbMax[1] > piece.grid.aabbMax[1] && coated.grid.aabbMin[1] < piece.grid.aabbMin[1]);
  const rockBefore = piece.cellsByMaterial.get("Rock_Type_00");
  const rockAfter = coated.cellsByMaterial.get("Rock_Type_00");
  const snow = coated.cellsByMaterial.get("FreshSnow_Type_00");
  assert.ok(snow !== undefined);
  // The rock does not change, under the coat and outside the area.
  for (const point of [[-4, -0.25, 0], [-4, -1, 3], [6, -0.25, 0], [-4, -5.75, 0]] as const) {
    assert.equal(isInside(rockAfter, indexAt(coated, point)), isInside(rockBefore, indexAt(piece, point)), `rock at ${point.join(", ")}`);
  }
  // The snow is above the top, under the area only. There is none in the rock. Its shapes are 2.5 ± 0.5 m high, so
  // the coat is up to about 1.25 m.
  assert.ok(isInside(snow, indexAt(coated, [-4, 0.5, 0])), "snow just above the top");
  assert.ok(!isInside(snow, indexAt(coated, [-4, -0.5, 0])), "no snow in the rock");
  assert.ok(!isInside(snow, indexAt(coated, [-4, 2.5, 0])), "no snow far above");
  assert.ok(!isInside(snow, indexAt(coated, [6, 0.5, 0])), "no snow outside the area");
});

/** The slab is rock where x is negative, and soil on the other side. */
function twoMaterialSlab(): VoxelPiece {
  const piece = slab();
  const rock = present(piece.cellsByMaterial.get("Rock_Type_00"));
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
  const at = (piece: VoxelPiece, material: string, point: Vector3) => isInside(
    piece.cellsByMaterial.get(material),
    indexAt(piece, point),
  );
  assert.ok(at(any, "Grass_Type_00", [-3, -0.5, 0]) && at(any, "Grass_Type_00", [3, -0.5, 0]), "any: grass on the rock and on the soil");
  assert.ok(!at(any, "Soil_Type_00", [3, -0.5, 0]));
  assert.ok(at(rockOnly, "Grass_Type_00", [-3, -0.5, 0]), "rock only: grass on the rock");
  assert.ok(at(rockOnly, "Soil_Type_00", [3, -0.5, 0]) && !at(rockOnly, "Grass_Type_00", [3, -0.5, 0]), "rock only: the soil stays");
});

test("a rain's own slope limit is the painter's limit for it", () => {
  const edgeRain: RainfallPaint = { ...RAIN, center: [8, 2, 0], scale: [1, 0.5, 1], shapeHeightRandomRange: 0, shapeWidthRandomRange: 0 };
  const point = [9.5, -1, 0] as const;
  const own = paintRainfalls(slab(), IDENTITY, [{ ...edgeRain, slopeLimit: 80 }], { maximumSlope: 180 }).piece;
  assert.ok(!isInside(own.cellsByMaterial.get("Grass_Type_00"), indexAt(own, point)), "80° of its own: the wall stays stone");
});

test("two coats laid on top stack: the second, on the first's material, lies above it, in a box grown for both", () => {
  const thick: RainfallPaint = {
    ...RAIN,
    material: "Snow_Type_00",
    target: ANY_MATERIAL,
    onTop: true,
    shapeWidthRandomRange: 0,
    shapeHeightRandomRange: 0,
    intervalRandomRange: 0,
    interval: 0.5,
    shapeHeight: 2,
  };
  const petals: RainfallPaint = { ...thick, material: "FreshSnow_Type_00", target: "Snow_Type_00", seed: "petals" };
  const piece = slab();
  const { piece: coated } = paintRainfalls(piece, IDENTITY, [thick, petals]);
  // The two coats need room, 1 m each. So the box goes at least 2 m above the top of the slab.
  assert.ok(coated.grid.aabbMax[1] >= piece.grid.aabbMax[1] + 2);
  const at = (material: string, point: Vector3) => isInside(coated.cellsByMaterial.get(material), indexAt(coated, point));
  assert.ok(at("Snow_Type_00", [-4, 0.5, 0]), "snow on the rock");
  assert.ok(at("FreshSnow_Type_00", [-4, 1.5, 0]), "petals on the snow");
  assert.ok(!at("FreshSnow_Type_00", [-4, 0.25, 0]), "no petals in the snow");
  assert.ok(at("Rock_Type_00", [-4, -0.5, 0]), "the rock stays");
});

test("a rain that falls elsewhere is skipped, and leaves the piece as it was; one whose drops may reach it is not", () => {
  const piece = slab();
  const { grid } = piece;
  assert.ok(!fallsElsewhere(grid, IDENTITY, RAIN));
  // The rain is 500 m away, then under the slab, then too high above it. The drops stop at the bottom of their area.
  const aside: RainfallPaint = { ...RAIN, center: [500, 2, 0] };
  assert.ok(fallsElsewhere(grid, IDENTITY, aside));
  assert.equal(dropCount(aside), 160);
  assert.ok(fallsElsewhere(grid, IDENTITY, { ...RAIN, center: [-4, -40, 0] }));
  assert.ok(fallsElsewhere(grid, IDENTITY, { ...RAIN, center: [-4, 40, 0] }));
  // The edge of the area is 0.2 m beside the slab. A drop can land on it, because its place changes a little.
  assert.ok(!fallsElsewhere(grid, IDENTITY, { ...RAIN, center: [15.2, 2, 0] }));
  // The same area turned by 90 degrees: it is now 16 m long along X, and reaches the slab.
  assert.ok(!fallsElsewhere(grid, IDENTITY, { ...RAIN, center: [17, 2, 0], rotation: [0, 90, 0] }));
  const { piece: after, report } = paintRainfalls(piece, IDENTITY, [aside]);
  assert.deepEqual(report, { drops: 160, hits: 0 });
  assert.deepEqual([...after.cellsByMaterial.keys()], ["Rock_Type_00"]);
  assert.deepEqual(after.cellsByMaterial.get("Rock_Type_00"), piece.cellsByMaterial.get("Rock_Type_00"));
  // Another rain falls on the slab. This one falls beside it, so it changes nothing.
  assert.deepEqual(paintRainfalls(piece, IDENTITY, [aside, RAIN]).piece, paintRainfalls(piece, IDENTITY, [RAIN]).piece);
});

/** The slab has a deep hole in its middle and a ball beside it. So the drops meet more than a flat top. */
function roughPiece(): VoxelPiece {
  const grid = makeGridAround({ low: [-10, -6, -10], high: [10, 6, 10] }, 0.8);
  const distances = new Float64Array(cellCountOf(grid));
  const [sizeX, sizeY] = grid.size;
  for (let index = 0; index < distances.length; index++) {
    const [px, py, pz] = samplePosition(grid, index % sizeX, Math.floor(index / sizeX) % sizeY, Math.floor(index / (sizeX * sizeY)));
    const land = Math.max(Math.abs(px) - 10, py, -6 - py, Math.abs(pz) - 10, 3 - Math.hypot(px, py, pz));
    distances[index] = Math.min(land, Math.hypot(px - 6, py - 3, pz + 5) - 2.5);
  }
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(distances, 0.8)]]) };
}

/**
 * The rock goes to the edge of the samples on each side. A drop that is skipped half a step too early would miss it.
 */
function fullPiece(): VoxelPiece {
  const grid = makeGridAround({ low: [-10, -6, -10], high: [10, 0, 10] }, 0.8);
  return { grid, cellsByMaterial: new Map([["Rock_Type_00", cellsFromSignedDistance(new Float64Array(cellCountOf(grid)).fill(-2), 0.8)]]) };
}

test("skipping the empty air around a piece changes nothing: the same drops, the same voxels as when every drop falls through it all", () => {
  // These rains are much larger than the piece, so most of their drops fall beside it. They are of each kind, and the
  // piece is placed in many ways.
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
      const over = { ...rain, center: mapVector(rain.center, (value, axis) => value + placement.position[axis]) };
      const list = [over, { ...over, seed: "second", material: "Soil_Type_00", target: ANY_MATERIAL, scale: [2, 6, 2] as const }];
      const skipping = paintRainfalls(piece, placement, list);
      const falling = paintRainfalls(piece, placement, list, { skipsAir: false });
      assert.deepEqual([skipping.report, skipping.piece.grid], [falling.report, falling.piece.grid], `${kind}, ${place}`);
      assert.deepEqual([...skipping.piece.cellsByMaterial.keys()], [...falling.piece.cellsByMaterial.keys()], `${kind}, ${place}`);
      for (const [material, cells] of falling.piece.cellsByMaterial) {
        const same = Buffer.from(cells.buffer).equals(Buffer.from(present(skipping.piece.cellsByMaterial.get(material)).buffer));
        assert.ok(same, `${kind}, ${place}: ${material}`);
      }
      painted += skipping.report.hits > 0 ? 1 : 0;
    }
  }
  assert.ok(painted >= 36, `the rains must fall on the piece for this to compare anything (${painted} did)`);
});
