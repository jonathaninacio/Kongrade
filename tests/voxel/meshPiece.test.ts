/**
 * Pieces made from 3D models (core/voxel/meshPiece.ts) and the STL files they come from (core/formats/stl.ts): a cube
 * made of triangles gives the same cells as the same box made with shapes (core/voxel/shapes.ts), and a model with a
 * hole in its surface is told apart.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readStl, writeStl } from "../../core/formats/stl.ts";
import { buildMeshPiece, meshSampleCount, openEdgeCount } from "../../core/voxel/meshPiece.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";

/** The 12 triangles of a box, facing outward. */
function boxTriangles(minimum: readonly number[], maximum: readonly number[]): Float32Array {
  const [x0, y0, z0] = minimum as [number, number, number];
  const [x1, y1, z1] = maximum as [number, number, number];
  const corner = (i: number): number[] => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  // Each face: four corners, counter-clockwise seen from outside.
  const faces = [
    [0, 2, 6, 4], // x0
    [1, 5, 7, 3], // x1
    [0, 4, 5, 1], // y0
    [2, 3, 7, 6], // y1
    [0, 1, 3, 2], // z0
    [4, 6, 7, 5], // z1
  ];
  const values: number[] = [];
  for (const [a, b, c, d] of faces as [number, number, number, number][]) {
    values.push(...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d));
  }
  return new Float32Array(values);
}

test("a cube of triangles gives the cells of the same box made with shapes", () => {
  const minimum = [-3, 0, -2];
  const maximum = [4, 5, 3];
  const fromModel = buildMeshPiece([{ triangles: boxTriangles(minimum, maximum), material: "Rock_Type_00" }], 0.5);
  const fromShapes = buildShapedPiece([{ shape: "box", minimum: [-3, 0, -2], maximum: [4, 5, 3], material: "Rock_Type_00" }], 0.5);
  assert.deepEqual(fromModel.grid, fromShapes.grid);
  const modelCells = fromModel.cellsByMaterial.get("Rock_Type_00");
  const shapeCells = fromShapes.cellsByMaterial.get("Rock_Type_00");
  assert.ok(modelCells !== undefined && shapeCells !== undefined);
  let different = 0;
  for (let index = 0; index < modelCells.length; index++) {
    if (Math.abs((modelCells[index] ?? 0) - (shapeCells[index] ?? 0)) > 1) {
      different++;
    }
  }
  assert.equal(different, 0);
});

test("two models in two materials share one grid; the same material is joined", () => {
  const piece = buildMeshPiece(
    [
      { triangles: boxTriangles([0, 0, 0], [4, 2, 4]), material: "Rock_Type_00" },
      { triangles: boxTriangles([1, 2, 1], [3, 4, 3]), material: "Grass_Type_00" },
      { triangles: boxTriangles([5, 0, 0], [6, 1, 1]), material: "Rock_Type_00" },
    ],
    1,
  );
  assert.deepEqual([...piece.cellsByMaterial.keys()], ["Grass_Type_00", "Rock_Type_00"]);
  assert.deepEqual(piece.grid.aabbMin, [0, 0, 0]);
  assert.deepEqual(piece.grid.aabbMax, [6, 4, 4]);
  assert.equal(meshSampleCount([{ triangles: boxTriangles([0, 0, 0], [6, 4, 4]), material: "Rock_Type_00" }], 1), 11 * 9 * 9);
});

test("a grid too large is refused before anything is built", () => {
  assert.throws(() => buildMeshPiece([{ triangles: boxTriangles([0, 0, 0], [100, 100, 100]), material: "Rock_Type_00" }], 0.5, 1_000_000), /samples/);
});

test("a closed model has no open edge; one without a face has some", () => {
  const closed = boxTriangles([0, 0, 0], [1, 1, 1]);
  assert.equal(openEdgeCount(closed), 0);
  assert.equal(openEdgeCount(closed.slice(0, closed.length - 18)), 4);
});

test("STL: binary and text files give the same triangles", () => {
  const triangles = boxTriangles([0, 0, 0], [1, 2, 3]);
  assert.deepEqual(readStl(writeStl(triangles)), triangles);
  const lines = ["solid cube"];
  for (let start = 0; start < triangles.length; start += 9) {
    lines.push("facet normal 0 0 0", "outer loop");
    for (let corner = 0; corner < 3; corner++) {
      lines.push(`vertex ${triangles[start + corner * 3]} ${triangles[start + corner * 3 + 1]} ${triangles[start + corner * 3 + 2]}`);
    }
    lines.push("endloop", "endfacet");
  }
  lines.push("endsolid cube");
  assert.deepEqual(readStl(new TextEncoder().encode(lines.join("\n"))), triangles);
  assert.throws(() => readStl(new Uint8Array(10)), /too short/);
});
