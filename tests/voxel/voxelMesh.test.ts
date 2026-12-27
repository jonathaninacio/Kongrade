/**
 * Makes triangles from voxels, for the viewer: fewer samples, then the surface. The pieces are made of simple shapes.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeVgeob } from "../../core/formats/vgeob.ts";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { reductionFor } from "../../core/voxel/mesh/densityGrid.ts";
import { reduceVgeob } from "../../core/voxel/mesh/reduceVgeob.ts";
import { buildSurfaceNet, type TriangleMesh } from "../../core/voxel/mesh/surfaceNet.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";

const BOX_MIN: Vector3 = [2, 1, 3];
const BOX_MAX: Vector3 = [12, 7, 9];

function boxMesh(reduction: number): TriangleMesh {
  const piece = buildShapedPiece(
    [{ shape: "box", minimum: BOX_MIN, maximum: BOX_MAX, material: "Rock_Type_00" }],
    0.5,
  );
  const cells = piece.cellsByMaterial.get("Rock_Type_00");
  assert.ok(cells !== undefined);
  const grid = reduceVgeob(encodeVgeob(cells), piece.grid, reduction);
  return buildSurfaceNet(grid);
}

function bounds(mesh: TriangleMesh): { minimum: number[]; maximum: number[] } {
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  for (let index = 0; index < mesh.positions.length; index++) {
    const axis = index % 3;
    const coordinate = mesh.positions[index] ?? 0;
    minimum[axis] = Math.min(minimum[axis] ?? Infinity, coordinate);
    maximum[axis] = Math.max(maximum[axis] ?? -Infinity, coordinate);
  }
  return { minimum, maximum };
}

test("a box comes out at its place and size, at full and reduced resolution", () => {
  for (const [reduction, tolerance] of [[1, 0.3], [2, 0.8]] as const) {
    const mesh = boxMesh(reduction);
    assert.ok(mesh.indices.length > 0, "the mesh has triangles");
    const { minimum, maximum } = bounds(mesh);
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs((minimum[axis] ?? 0) - (BOX_MIN[axis] ?? 0)) <= tolerance, `k=${reduction} min ${axis}: ${minimum[axis]}`);
      assert.ok(Math.abs((maximum[axis] ?? 0) - (BOX_MAX[axis] ?? 0)) <= tolerance, `k=${reduction} max ${axis}: ${maximum[axis]}`);
    }
  }
});

test("the triangles face outward", () => {
  const mesh = boxMesh(1);
  const center = [(BOX_MIN[0] + BOX_MAX[0]) / 2, (BOX_MIN[1] + BOX_MAX[1]) / 2, (BOX_MIN[2] + BOX_MAX[2]) / 2];
  const point = (vertex: number): number[] => [0, 1, 2].map((axis) => mesh.positions[vertex * 3 + axis] ?? 0);
  let outward = 0;
  const triangles = mesh.indices.length / 3;
  for (let triangle = 0; triangle < triangles; triangle++) {
    const [a, b, c] = [0, 1, 2].map((corner) => point(mesh.indices[triangle * 3 + corner] ?? 0));
    assert.ok(a !== undefined && b !== undefined && c !== undefined);
    const u = [0, 1, 2].map((axis) => (b[axis] ?? 0) - (a[axis] ?? 0));
    const v = [0, 1, 2].map((axis) => (c[axis] ?? 0) - (a[axis] ?? 0));
    const normal = [
      (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
      (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
      (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
    ];
    const away = [0, 1, 2].map((axis) => (a[axis] ?? 0) - (center[axis] ?? 0));
    if ((normal[0] ?? 0) * (away[0] ?? 0) + (normal[1] ?? 0) * (away[1] ?? 0) + (normal[2] ?? 0) * (away[2] ?? 0) > 0) {
      outward++;
    }
  }
  assert.ok(outward / triangles > 0.99, `${outward} of ${triangles} triangles face outward`);
});

test("the reduction keeps big grids under the sample budget", () => {
  assert.equal(reductionFor([100, 100, 100], 2_000_000), 1);
  assert.equal(reductionFor([1000, 500, 1000], 2_000_000), 7);
});

test("a file that is not .vgeob is refused", () => {
  assert.throws(() => reduceVgeob(new Uint8Array(20), { size: [2, 2, 2], origin: [0, 0, 0], cellSize: 1 }, 1), /not a \.vgeob file/);
});
