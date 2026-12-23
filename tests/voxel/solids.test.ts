import { test } from "node:test";
import assert from "node:assert/strict";

import { EMPTY_CELL, FULL_CELL } from "../../core/formats/vgeob.ts";
import { buildSolidPiece, distanceToSolid, solidBounds, type Solid } from "../../core/voxel/solids.ts";
import type { VoxelGrid } from "../../core/voxel/voxelGrid.ts";

const solid = (form: Solid["form"], effect: Solid["effect"], size: [number, number, number], rotation: [number, number, number] = [0, 0, 0], center: [number, number, number] = [0, 0, 0]): Solid => ({
  form,
  effect,
  center,
  size,
  rotation,
  material: "Rock_Type_00",
});

/** The cell at the sample nearest to `point`. */
function cellAt(grid: VoxelGrid, cells: ArrayLike<number>, point: [number, number, number]): number | undefined {
  const index = point.map((value, axis) => Math.round((value - (grid.aabbMin[axis] ?? 0)) / grid.cellSize + 2)) as [number, number, number];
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
  // A 20 × 2 × 2 bar turned 90° about Y lies along Z.
  const bar = solid("cube", "write", [20, 2, 2], [0, 90, 0]);
  assert.ok(distanceToSolid([0, 0, 9], bar) < 0);
  assert.ok(distanceToSolid([9, 0, 0], bar) > 0);
  const { minimum, maximum } = solidBounds(bar);
  assert.ok(Math.abs((maximum[2] ?? 0) - 10) < 1e-9 && Math.abs((minimum[2] ?? 0) + 10) < 1e-9);
  assert.ok(Math.abs((maximum[0] ?? 0) - 1) < 1e-9);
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
  const soil = (form: Solid["form"], effect: Solid["effect"], size: [number, number, number], center: [number, number, number]): Solid => ({
    ...solid(form, effect, size, [0, 0, 0], center),
    material: "Soil_Type_00",
  });
  // Rock on the left, soil on the right; a Dig of soil across both, then an Erase across both, lower down.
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

/** A closed box's 12 triangles, from `low` to `high` (metres), facing outward. */
function boxTriangles(low: [number, number, number], high: [number, number, number]): Float32Array {
  const corner = (index: number): number[] => [index & 1 ? high[0] : low[0], index & 2 ? high[1] : low[1], index & 4 ? high[2] : low[2]];
  const faces = [
    [0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5],
  ];
  const values: number[] = [];
  for (const [a, b, c, d] of faces as [number, number, number, number][]) {
    values.push(...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d));
  }
  return new Float32Array(values);
}

test("a model solid writes its parts in their materials, stretched by its size; a model cuts as a shape", () => {
  // A model of two parts: rock from x -4 to 0, soil from 0 to 4 (a 4 m tall box), stretched twice on Y.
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
  // An Erase model (a 2 m box) through a Write cube.
  const cut = buildSolidPiece(
    [solid("cube", "write", [10, 10, 10]), { ...model, effect: "erase", size: [1, 1, 1], mesh: [{ triangles: boxTriangles([-1, -1, -1], [1, 1, 1]), material: "Rock_Type_00" }] }],
    0.5,
  );
  const cells = cut.cellsByMaterial.get("Rock_Type_00");
  assert.ok(cells !== undefined);
  assert.equal(cellAt(cut.grid, cells, [0, 0, 0]), EMPTY_CELL);
  assert.equal(cellAt(cut.grid, cells, [3, 3, 3]), FULL_CELL);
  assert.throws(() => buildSolidPiece([{ ...model, mesh: [] }], 1), /model's triangles/);
});

test("the cone, pyramid, wedge and ring: their surfaces are where the window draws them", () => {
  const near = (form: Solid["form"], point: [number, number, number], size: [number, number, number] = [10, 20, 10]): number => distanceToSolid(point, solid(form, "write", size));
  // On the surface: the tip, the base's edge, halfway up the slant.
  for (const point of [[0, 10, 0], [5, -10, 0], [2.5, 0, 0], [0, 0, -2.5]] as [number, number, number][]) {
    assert.ok(Math.abs(near("cone", point)) < 1e-9, `cone ${point.join(",")}`);
    assert.ok(Math.abs(near("pyramid", point)) < 1e-9, `pyramid ${point.join(",")}`);
  }
  // A pyramid has corners a cone has not.
  assert.ok(near("pyramid", [4.5, -9.5, 4.5]) < 0 && near("cone", [4.5, -9.5, 4.5]) > 0);
  // The wedge: full at its back (-Z), nothing at the top of its front, its slope through its middle.
  assert.ok(Math.abs(near("wedge", [0, 0, 0])) < 1e-9);
  assert.ok(near("wedge", [0, 8, -4.5]) < 0 && near("wedge", [0, 8, 4.5]) > 0 && near("wedge", [0, -9, 4]) < 0 && near("wedge", [6, -9, -4]) > 0);
  // The ring: a hole of 60 % of its width, a wall of 20 % on each side.
  assert.ok(near("ring", [0, 0, 0]) > 0 && near("ring", [4, 0, 0]) < 0 && near("ring", [2.9, 0, 0]) > 0 && near("ring", [0, 0, -3.1]) < 0);
  assert.ok(Math.abs(near("ring", [3, 0, 0])) < 1e-9 && Math.abs(near("ring", [5, 0, 0])) < 1e-9 && near("ring", [4, 11, 0]) === 1);
  // Stretched, each stays in its box.
  for (const form of ["cone", "pyramid", "wedge", "ring"] as const) {
    const { minimum, maximum } = solidBounds(solid(form, "write", [30, 8, 12]));
    assert.deepEqual([[...minimum], [...maximum]], [[-15, -4, -6], [15, 4, 6]]);
    assert.ok(near(form, [15.5, 0, 0], [30, 8, 12]) > 0 && near(form, [0, 4.5, 0], [30, 8, 12]) > 0);
    const piece = buildSolidPiece([solid(form, "write", [30, 8, 12])], 1);
    assert.ok([...(piece.cellsByMaterial.get("Rock_Type_00") ?? [])].some((cell) => cell === FULL_CELL), form);
  }
  // Round edges: a ring's too, its corner taken away.
  assert.ok(distanceToSolid([4.95, 9.95, 0], { ...solid("ring", "write", [10, 20, 10]), rounding: 1 }) > 0);
});
