/**
 * The voxel pieces made from the blocks of an author.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_CELL, FULL_CELL } from "../../core/formats/vgeob.ts";
import { mapVector, type Vector3 } from "../../core/geometry/vector3.ts";
import { buildSolidPiece } from "../../core/voxel/solids/buildSolidPiece.ts";
import { distanceToSolid, solidBounds } from "../../core/voxel/solids/solidDistance.ts";
import type { Solid } from "../../core/voxel/solids/solidTypes.ts";
import type { VoxelGrid } from "../../core/voxel/voxelGrid.ts";
import { boxTriangles } from "../support/boxTriangles.ts";

const solid = (form: Solid["form"], effect: Solid["effect"], size: Vector3, rotation: Vector3 = [0, 0, 0], center: Vector3 = [0, 0, 0]): Solid => ({
  form,
  effect,
  center,
  size,
  rotation,
  material: "Rock_Type_00",
});

/** The cell at the sample nearest to `point`. */
function cellAt(grid: VoxelGrid, cells: ArrayLike<number>, point: Vector3): number | undefined {
  const index = mapVector(point, (value, axis) => Math.round((value - grid.aabbMin[axis]) / grid.cellSize + 2));
  const [sizeX, sizeY] = grid.size;
  return cells[index[0] + sizeX * (index[1] + sizeY * index[2])];
}

test("a solid's distance: exact for a cube, a round sphere and a round cylinder", () => {
  assert.equal(distanceToSolid([7, 0, 0], solid("cube", "write", [10, 4, 4])), 2);
  assert.equal(distanceToSolid([0, 0, 0], solid("cube", "write", [10, 4, 4])), -2);
  assert.ok(Math.abs(distanceToSolid([0, 8, 0], solid("sphere", "write", [10, 10, 10])) - 3) < 1e-9);
  assert.ok(Math.abs(distanceToSolid([6, 0, 0], solid("cylinder", "write", [10, 20, 10])) - 1) < 1e-9);
  assert.ok(Math.abs(distanceToSolid([0, 12, 0], solid("cylinder", "write", [10, 20, 10])) - 2) < 1e-9);
});

test("a turned solid is measured in its own frame, and its box holds it turned", () => {
  // A bar of 20 × 2 × 2, turned by 90° around Y, is along Z.
  const bar = solid("cube", "write", [20, 2, 2], [0, 90, 0]);
  assert.ok(distanceToSolid([0, 0, 9], bar) < 0);
  assert.ok(distanceToSolid([9, 0, 0], bar) > 0);
  const { low, high } = solidBounds(bar);
  assert.ok(Math.abs(high[2] - 10) < 1e-9 && Math.abs(low[2] + 10) < 1e-9);
  assert.ok(Math.abs(high[0] - 1) < 1e-9);
});

test("Erase and Dig solids cut the Write solids; the grid holds the Write solids only", () => {
  const piece = buildSolidPiece(
    [solid("cube", "write", [10, 10, 10]), solid("sphere", "erase", [6, 6, 6]), solid("cylinder", "dig", [2, 40, 2], [0, 0, 0], [4, 0, 4])],
    0.5,
  );
  const cells = piece.cellsByMaterial.get("Rock_Type_00");
  assert.ok(cells !== undefined);
  assert.equal(cellAt(piece.grid, cells, [0, 0, 0]), EMPTY_CELL);
  assert.equal(cellAt(piece.grid, cells, [-4, -4, -4]), FULL_CELL);
  assert.equal(cellAt(piece.grid, cells, [4, 4, 4]), EMPTY_CELL);
  assert.ok((piece.grid.aabbMax[1] ?? 0) < 10);
});

test("a Dig solid takes its own material only; an Erase solid takes every material", () => {
  const soil = (form: Solid["form"], effect: Solid["effect"], size: Vector3, center: Vector3): Solid => ({
    ...solid(form, effect, size, [0, 0, 0], center),
    material: "Soil_Type_00",
  });
  // Rock is on the left, and soil on the right. A Dig of soil goes through both, then an Erase does it lower.
  const piece = buildSolidPiece(
    [
      solid("cube", "write", [10, 10, 10], [0, 0, 0], [-5, 0, 0]),
      soil("cube", "write", [10, 10, 10], [5, 0, 0]),
      soil("cube", "dig", [20, 2, 2], [0, 2, 0]),
      soil("cube", "erase", [20, 2, 2], [0, -2, 0]),
    ],
    0.5,
  );
  const rock = piece.cellsByMaterial.get("Rock_Type_00");
  const earth = piece.cellsByMaterial.get("Soil_Type_00");
  assert.ok(rock !== undefined && earth !== undefined);
  assert.equal(cellAt(piece.grid, earth, [5, 2, 0]), EMPTY_CELL, "the soil is dug out");
  assert.equal(cellAt(piece.grid, rock, [-5, 2, 0]), FULL_CELL, "the rock stays whole");
  assert.equal(cellAt(piece.grid, earth, [5, -2, 0]), EMPTY_CELL, "Erase: the soil goes");
  assert.equal(cellAt(piece.grid, rock, [-5, -2, 0]), EMPTY_CELL, "Erase: the rock goes too");
});

test("a piece of solids needs a Write solid", () => {
  assert.throws(() => buildSolidPiece([solid("cube", "erase", [2, 2, 2])], 1), /at least one Write solid/);
});

test("a model solid writes its parts in their materials, stretched by its size; a model cuts as a shape", () => {
  // A model with two parts, 4 m high. It is rock from −4 to 0 on X, and soil from 0 to 4. It is stretched twice on Y.
  const model: Solid = {
    form: "model",
    effect: "write",
    center: [0, 0, 0],
    size: [1, 2, 1],
    rotation: [0, 0, 0],
    material: "Rock_Type_00",
    mesh: [
      { triangles: boxTriangles([-4, 0, -2], [0, 4, 2]), material: "Rock_Type_00" },
      { triangles: boxTriangles([0, 0, -2], [4, 4, 2]), material: "Soil_Type_00" },
    ],
  };
  const piece = buildSolidPiece([model], 0.5);
  const rock = piece.cellsByMaterial.get("Rock_Type_00");
  const soil = piece.cellsByMaterial.get("Soil_Type_00");
  assert.ok(rock !== undefined && soil !== undefined);
  assert.equal(cellAt(piece.grid, rock, [-2, 6, 0]), FULL_CELL, "stretched to 8 m tall");
  assert.equal(cellAt(piece.grid, soil, [2, 6, 0]), FULL_CELL);
  assert.equal(cellAt(piece.grid, rock, [2, 6, 0]), EMPTY_CELL);
  // An Erase block with the form of a model, a box of 2 m. It goes through a cube of Write.
  const cut = buildSolidPiece(
    [
      solid("cube", "write", [10, 10, 10]),
      {
        ...model,
        effect: "erase",
        size: [1, 1, 1],
        mesh: [{ triangles: boxTriangles([-1, -1, -1], [1, 1, 1]), material: "Rock_Type_00" }],
      },
    ],
    0.5,
  );
  const cells = cut.cellsByMaterial.get("Rock_Type_00");
  assert.ok(cells !== undefined);
  assert.equal(cellAt(cut.grid, cells, [0, 0, 0]), EMPTY_CELL);
  assert.equal(cellAt(cut.grid, cells, [3, 3, 3]), FULL_CELL);
  assert.throws(() => buildSolidPiece([{ ...model, mesh: [] }], 1), /model's triangles/);
});

test("the cone, pyramid, wedge and ring: their surfaces are where the window draws them", () => {
  const near = (form: Solid["form"], point: Vector3, size: Vector3 = [10, 20, 10]): number =>
    distanceToSolid(point, solid(form, "write", size));
  // These points are on the surface: the tip, the edge of the base, and the middle of the slope.
  for (const point of [[0, 10, 0], [5, -10, 0], [2.5, 0, 0], [0, 0, -2.5]] as const) {
    assert.ok(Math.abs(near("cone", point)) < 1e-9, `cone ${point.join(",")}`);
    assert.ok(Math.abs(near("pyramid", point)) < 1e-9, `pyramid ${point.join(",")}`);
  }
  // A pyramid has corners, and a cone has none.
  assert.ok(near("pyramid", [4.5, -9.5, 4.5]) < 0 && near("cone", [4.5, -9.5, 4.5]) > 0);
  // The wedge has its whole height at its back (−Z), and none at its front. Its slope goes through its middle.
  assert.ok(Math.abs(near("wedge", [0, 0, 0])) < 1e-9);
  assert.ok(near("wedge", [0, 8, -4.5]) < 0 && near("wedge", [0, 8, 4.5]) > 0 && near("wedge", [0, -9, 4]) < 0 && near("wedge", [6, -9, -4]) > 0);
  // The hole of the ring is 60 % of its width. Its wall is 20 % on each side.
  assert.ok(near("ring", [0, 0, 0]) > 0 && near("ring", [4, 0, 0]) < 0 && near("ring", [2.9, 0, 0]) > 0 && near("ring", [0, 0, -3.1]) < 0);
  assert.ok(Math.abs(near("ring", [3, 0, 0])) < 1e-9 && Math.abs(near("ring", [5, 0, 0])) < 1e-9 && near("ring", [4, 11, 0]) === 1);
  // Each shape stays in its box when it is stretched.
  for (const form of ["cone", "pyramid", "wedge", "ring"] as const) {
    const { low, high } = solidBounds(solid(form, "write", [30, 8, 12]));
    assert.deepEqual([[...low], [...high]], [[-15, -4, -6], [15, 4, 6]]);
    assert.ok(near(form, [15.5, 0, 0], [30, 8, 12]) > 0 && near(form, [0, 4.5, 0], [30, 8, 12]) > 0);
    const piece = buildSolidPiece([solid(form, "write", [30, 8, 12])], 1);
    assert.ok([...(piece.cellsByMaterial.get("Rock_Type_00") ?? [])].some((cell) => cell === FULL_CELL), form);
  }
  // The edges of a ring can be round too, so its corner is not there.
  assert.ok(distanceToSolid([4.95, 9.95, 0], { ...solid("ring", "write", [10, 20, 10]), rounding: 1 }) > 0);
});
