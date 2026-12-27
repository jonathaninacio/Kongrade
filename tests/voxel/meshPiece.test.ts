/**
 * The voxel pieces made from 3D models (core/voxel/models/), and the STL files of these models (core/formats/stl.ts).
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readStl, writeStl } from "../../core/formats/stl.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { buildMeshPiece, meshSampleCount } from "../../core/voxel/models/buildMeshPiece.ts";
import { openEdgeCount } from "../../core/voxel/models/openEdges.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";
import { boxTriangles } from "../support/boxTriangles.ts";

test("a cube of triangles gives the cells of the same box made with shapes", () => {
  const minimum: Vector3 = [-3, 0, -2];
  const maximum: Vector3 = [4, 5, 3];
  const fromModel = buildMeshPiece([{ triangles: boxTriangles(minimum, maximum), material: "Rock_Type_00" }], 0.5);
  const fromShapes = buildShapedPiece([{ shape: "box", minimum, maximum, material: "Rock_Type_00" }], 0.5);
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
  assert.throws(
    () => buildMeshPiece([{ triangles: boxTriangles([0, 0, 0], [100, 100, 100]), material: "Rock_Type_00" }], 0.5, {
      maxSamples: 1_000_000,
    }),
    /samples/,
  );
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
