/**
 * The reader of the 3D models, and their rest pose. The first tests use numbers made here. The other ones read models
 * of the game with a known size: Donkey Kong is about 2.8 units tall and 6.7 wide with his arms out.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { BfresVertexAttribute } from "../../core/formats/bfres/modelTypes.ts";
import { readBfres } from "../../core/formats/bfres/readBfres.ts";
import { boneLocalMatrix, rotationRows } from "../../core/formats/bfres/restPose.ts";
import { attributeFormat, halfToNumber, readVertexAttribute } from "../../core/formats/bfres/vertexAttributes.ts";
import { type Box, boxAroundBoxes } from "../../core/geometry/box.ts";
import { type AxisIndex, stepBetween, type Vector3, vectorFrom } from "../../core/geometry/vector3.ts";
import { modelRestPose, type ShapePoints } from "../../editor/viewer/gameModels/modelRestPose.ts";
import { testsOnGame } from "../support/gameFiles.ts";

const AXES: readonly AxisIndex[] = [0, 1, 2];

/** The box around all the points of some shapes. */
function boxOf(shapes: readonly ShapePoints[]): Box {
  return boxAroundBoxes(
    shapes.map(({ positions }) => {
      const along = (axis: AxisIndex): Float32Array => positions.filter((_, index) => index % 3 === axis);
      const lowest = vectorFrom((axis) => along(axis).reduce((low, value) => Math.min(low, value), Infinity));
      return { low: lowest, high: vectorFrom((axis) => along(axis).reduce((high, value) => Math.max(high, value), -Infinity)) };
    }),
  );
}

function sizeOf({ low, high }: Box): Vector3 {
  return stepBetween(low, high);
}

function attribute(code: number, bytes: number[], stride: number): BfresVertexAttribute {
  return { name: "_x0", format: attributeFormat(code), buffer: new Uint8Array(bytes), stride, offset: 0 };
}

test("attribute formats: byte 0 is the number kind, byte 1 the layout", () => {
  assert.deepEqual(attributeFormat(0x0518), { code: 0x0518, numberKind: "float", componentCount: 3, componentBits: 32, byteSize: 12 });
  assert.equal(attributeFormat(0x0512).byteSize, 4);
  assert.equal(attributeFormat(0x020e).byteSize, 4);
  assert.equal(attributeFormat(0x030b).numberKind, "uint");
  assert.throws(() => attributeFormat(0x0699), /Unknown vertex attribute format/);
});

test("half floats", () => {
  assert.equal(halfToNumber(0x3c00), 1);
  assert.equal(halfToNumber(0xc000), -2);
  assert.equal(halfToNumber(0x3800), 0.5);
  assert.equal(halfToNumber(0x0001), 2 ** -24);
});

test("packed 10-10-10-2 normals give -1..1 per component", () => {
  // x is 511, which means 1. y is −511, which means −1. z is 0.
  const packed = 511 | ((-511 & 0x3ff) << 10);
  const values = readVertexAttribute(attribute(0x020e, [packed & 0xff, (packed >> 8) & 0xff, (packed >> 16) & 0xff, packed >>> 24], 4), 1);
  assert.deepEqual([...values.subarray(0, 3)], [1, -1, 0]);
});

test("normalized and integer components, with a stride", () => {
  // Two points, 8 bytes apart. The 4 bytes between them belong to something else.
  const colours = readVertexAttribute(attribute(0x010b, [255, 0, 51, 102, 9, 9, 9, 9, 0, 255, 0, 255], 8), 2);
  assert.deepEqual([...colours].map((value) => Math.round(value * 100) / 100), [1, 0, 0.2, 0.4, 0, 1, 0, 1]);
  const indices = readVertexAttribute(attribute(0x0309, [3, 200, 7, 7], 4), 1);
  assert.deepEqual([...indices], [3, 200]);
});

test("Euler angles turn around X first, then Y, then Z", () => {
  // A quarter turn around X, then one around Z. The axis Y goes to Z, and stays there.
  const rows = rotationRows([Math.PI / 2, 0, Math.PI / 2, 1], "euler");
  const y = [rows[1] ?? 0, rows[4] ?? 0, rows[7] ?? 0].map((value) => Math.round(value) + 0);
  assert.deepEqual(y, [0, 0, 1]);
  // The turn around X does not change the axis X. The one around Z sends it to Y.
  const x = [rows[0] ?? 0, rows[3] ?? 0, rows[6] ?? 0].map((value) => Math.round(value) + 0);
  assert.deepEqual(x, [0, 1, 0]);
});

test("a quaternion and the same Euler turn give the same matrix", () => {
  const half = Math.SQRT1_2;
  const quaternion = rotationRows([0, half, 0, half], "quaternion");
  const euler = rotationRows([0, Math.PI / 2, 0, 1], "euler");
  quaternion.forEach((value, index) => assert.ok(Math.abs(value - (euler[index] ?? 0)) < 1e-9));
});

test("a bone matrix is translation × rotation × scale", () => {
  const matrix = boneLocalMatrix(
    {
      name: "b",
      parentIndex: -1,
      smoothMatrixIndex: -1,
      rigidMatrixIndex: -1,
      scale: [2, 1, 1],
      rotation: [0, 0, Math.PI / 2, 1],
      translation: [5, 0, 0],
    },
    "euler",
  );
  // The point (1, 0, 0) is stretched to (2, 0, 0), turned to (0, 2, 0), then moved to (5, 2, 0).
  const x = (matrix[0] ?? 0) + (matrix[12] ?? 0);
  const y = (matrix[1] ?? 0) + (matrix[13] ?? 0);
  assert.ok(Math.abs(x - 5) < 1e-9 && Math.abs(y - 2) < 1e-9);
});

test("a file that is not BFRES is refused", () => {
  assert.throws(() => readBfres(new Uint8Array(64)), /not a BFRES file/);
});

testsOnGame("the game's models read and pose", ({ romfs }) => {
  test("the sinkhole peg: its shapes, levels of detail, materials and textures", () => {
    const model = readBfres(romfs.readFile("Model/SinkholeGeneratorMain.SinkholeGeneratorMain.bfres.zs")).models[0];
    assert.ok(model !== undefined);
    assert.equal(model.name, "SinkholeGeneratorMain");
    assert.deepEqual(model.shapes.map((shape) => shape.name), [
      "Body_1__Mt_Body",
      "Crack1__Mt_Crack",
      "Damage1_1__Mt_Body",
      "Crack2__Mt_Crack",
      "Damage2_1__Mt_Body",
    ]);
    assert.deepEqual(model.materials.map((material) => material.name), ["Mt_Body", "Mt_Crack"]);
    const body = model.materials[0];
    assert.equal(body?.textureNames[0], "SinkholeGeneratorMainBody_Alb");
    assert.equal(body?.samplerNames[0], "_a0");
    for (const texture of body?.textureNames ?? []) {
      assert.ok(romfs.has(`Tex/${texture}.bntx.zs`), `texture ${texture}`);
    }
    const shape = model.shapes[0];
    assert.equal(shape?.meshes.length, 2);
    // The second level of detail has fewer triangles.
    assert.ok((shape?.meshes[1]?.indices.length ?? 0) < (shape?.meshes[0]?.indices.length ?? 0));
  });

  test("Donkey Kong in the rest pose: his size, and his badges on his body", () => {
    const model = readBfres(romfs.readFile("Model/DonkeyKong.DonkeyKong.bfres.zs")).models[0];
    assert.ok(model !== undefined);
    const meshes = modelRestPose(model);
    const [width, height] = sizeOf(boxOf(meshes));
    assert.ok(Math.abs(height - 2.8) < 0.1, `height ${height}`);
    assert.ok(Math.abs(width - 6.7) < 0.1, `width ${width}`);
    const body = boxOf(meshes.filter((mesh) => mesh.shapeName.startsWith("Pants")));
    for (const badge of meshes.filter((mesh) => mesh.shapeName.startsWith("PlayerBadge"))) {
      const { low, high } = boxOf([badge]);
      const isInside = AXES.every((axis) => low[axis] > body.low[axis] - 0.05 && high[axis] < body.high[axis] + 0.05);
      assert.ok(isInside, `${badge.shapeName} is not on the body`);
    }
    for (const mesh of meshes) {
      const normals = mesh.normals;
      assert.ok(normals !== null);
      assert.ok(Math.abs(Math.hypot(normals[0] ?? 0, normals[1] ?? 0, normals[2] ?? 0) - 1) < 1e-3);
    }
  });
});
