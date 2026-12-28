/** The voxels of an imported model are made again only when their shape changes. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { ImportedModel } from "../../editor/viewer/document/importedModel.ts";
import { encodeTriangles } from "../../editor/viewer/document/modelTriangles.ts";
import { importedModelMesh } from "../../editor/viewer/gameModels/importedModelMesh.ts";
import { boxTriangles } from "../support/boxTriangles.ts";

const LOW = encodeTriangles(boxTriangles([0, 0, 0], [6, 3, 6]));
const HIGH = encodeTriangles(boxTriangles([0, 5, 0], [6, 9, 6]));

function house(low: string, high: string, changes: Partial<ImportedModel> = {}): ImportedModel {
  const elements = [
    { name: "Low", material: low, palette: null, triangles: LOW },
    { name: "High", material: high, palette: null, triangles: HIGH },
  ];
  return { id: "m1", name: "House", cellSize: 1, elements, ...changes };
}

test("other materials keep the voxels, and each part takes its own", () => {
  const before = importedModelMesh(house("Rock_Type_00", "Sand_Type_00"));
  // In the order of the alphabet, the second part now comes first.
  const after = importedModelMesh(house("Soil_Type_01", "Rock_Type_00", { name: "Red house" }));
  assert.equal(after.geometry, "Red house");
  assert.deepEqual(before.materials.map(({ name }) => name), ["Rock_Type_00", "Sand_Type_00"]);
  assert.deepEqual(after.materials.map(({ name }) => name), ["Soil_Type_01", "Rock_Type_00"]);
  after.materials.forEach(({ positions }, index) => assert.equal(positions, before.materials[index]?.positions));
});

test("parts that take the same material are joined, and other cells make other voxels", () => {
  assert.equal(importedModelMesh(house("Rock_Type_00", "Rock_Type_00")).materials.length, 1);
  const [medium] = importedModelMesh(house("Rock_Type_00", "Sand_Type_00")).materials;
  const [fine] = importedModelMesh(house("Rock_Type_00", "Sand_Type_00", { cellSize: 0.5 })).materials;
  assert.ok((fine?.indices.length ?? 0) > (medium?.indices.length ?? 0));
});
