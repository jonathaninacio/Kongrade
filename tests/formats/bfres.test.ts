/**
 * The BFRES model reader and the rest pose. The number formats are checked on hand-made values; the tests on the real
 * game read models whose size and parts we know: Donkey Kong is about 2.8 units tall and about 6.7 wide with his arms
 * out, and his badges (rigid parts, each one in the frame of a bone) must end up on his body.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { attributeFormat, halfToNumber, readBfres, readVertexAttribute, type BfresVertexAttribute } from "../../core/formats/bfres.ts";
import { boneLocalMatrix, rotationRows } from "../../core/formats/bfresSkeleton.ts";
import { boundsOf, modelRestPose } from "../../editor/viewer/modelMesh.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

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
  // x = 511 (1), y = -511 (-1), z = 0.
  const packed = 511 | ((-511 & 0x3ff) << 10);
  const values = readVertexAttribute(attribute(0x020e, [packed & 0xff, (packed >> 8) & 0xff, (packed >> 16) & 0xff, packed >>> 24], 4), 1);
  assert.deepEqual([...values.subarray(0, 3)], [1, -1, 0]);
});

test("normalized and integer components, with a stride", () => {
  // Two vertices, 8 bytes apart; the 4 bytes between them belong to another attribute.
  const colours = readVertexAttribute(attribute(0x010b, [255, 0, 51, 102, 9, 9, 9, 9, 0, 255, 0, 255], 8), 2);
  assert.deepEqual([...colours].map((value) => Math.round(value * 100) / 100), [1, 0, 0.2, 0.4, 0, 1, 0, 1]);
  const indices = readVertexAttribute(attribute(0x0309, [3, 200, 7, 7], 4), 1);
  assert.deepEqual([...indices], [3, 200]);
});

test("Euler angles turn around X first, then Y, then Z", () => {
  // A quarter turn around X, then a quarter turn around Z: the Y axis goes to Z, then stays on Z.
  const rows = rotationRows([Math.PI / 2, 0, Math.PI / 2, 1], "euler");
  const y = [rows[1] ?? 0, rows[4] ?? 0, rows[7] ?? 0].map((value) => Math.round(value) + 0);
  assert.deepEqual(y, [0, 0, 1]);
  // The X axis: unchanged by the turn around X, then sent to Y by the turn around Z.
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
  const matrix = boneLocalMatrix({ name: "b", parentIndex: -1, smoothMatrixIndex: -1, rigidMatrixIndex: -1, scale: [2, 1, 1], rotation: [0, 0, Math.PI / 2, 1], translation: [5, 0, 0] }, "euler");
  // The point (1, 0, 0) is scaled to (2, 0, 0), turned to (0, 2, 0), then moved to (5, 2, 0).
  const x = (matrix[0] ?? 0) + (matrix[12] ?? 0);
  const y = (matrix[1] ?? 0) + (matrix[13] ?? 0);
  assert.ok(Math.abs(x - 5) < 1e-9 && Math.abs(y - 2) < 1e-9);
});

test("a file that is not BFRES is refused", () => {
  assert.throws(() => readBfres(new Uint8Array(64)), /not a BFRES file/);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the game's models read and pose", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("the sinkhole peg: its shapes, levels of detail, materials and textures", () => {
    const model = readBfres(romfs.readFile("Model/SinkholeGeneratorMain.SinkholeGeneratorMain.bfres.zs")).models[0];
    assert.ok(model !== undefined);
    assert.equal(model.name, "SinkholeGeneratorMain");
    assert.deepEqual(model.shapes.map((shape) => shape.name), ["Body_1__Mt_Body", "Crack1__Mt_Crack", "Damage1_1__Mt_Body", "Crack2__Mt_Crack", "Damage2_1__Mt_Body"]);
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
    const [minX, minY, , maxX, maxY] = boundsOf(meshes);
    assert.ok(Math.abs(maxY - minY - 2.8) < 0.1, `height ${maxY - minY}`);
    assert.ok(Math.abs(maxX - minX - 6.7) < 0.1, `width ${maxX - minX}`);
    const body = boundsOf(meshes.filter((mesh) => mesh.shapeName.startsWith("Pants")));
    for (const badge of meshes.filter((mesh) => mesh.shapeName.startsWith("PlayerBadge"))) {
      const box = boundsOf([badge]);
      for (let axis = 0; axis < 3; axis++) {
        assert.ok((box[axis] ?? 0) > (body[axis] ?? 0) - 0.05 && (box[axis + 3] ?? 0) < (body[axis + 3] ?? 0) + 0.05, `${badge.shapeName} axis ${axis}`);
      }
    }
    for (const mesh of meshes) {
      const normals = mesh.normals;
      assert.ok(normals !== null);
      assert.ok(Math.abs(Math.hypot(normals[0] ?? 0, normals[1] ?? 0, normals[2] ?? 0) - 1) < 1e-3);
    }
  });
}
