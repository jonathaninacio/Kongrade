/** Shapes written in a field of the ground: its cells, its edges and its chunks. The field is small and invented. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { compressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { bakeShapes } from "../../core/voxel/ground/bakeShapes.ts";
import { GroundField } from "../../core/voxel/ground/GroundField.ts";
import { readFieldMesh } from "../../core/voxel/ground/groundMesh.ts";
import type { CylinderShape } from "../../core/voxel/shapes.ts";

const FOLDER = "Voxel/Const/TestScene/field/";

/** The files of a game that only has these ones. */
function sourceOf(files: Map<string, Uint8Array>): GameFileSource {
  return {
    has: (path) => files.has(path),
    readFile: (path) => {
      const data = files.get(path);
      if (data === undefined) {
        throw new Error(`no ${path}`);
      }
      return data;
    },
  };
}

/**
 * A field of 16 × 16 × 16 cells of 1 m, so 2 × 2 × 2 chunks. With `floor`, chunk 0 has a full floor from y = 0 to 1.
 */
function fieldFiles(floor: boolean): Map<string, Uint8Array> {
  const info = new Uint8Array(36);
  const view = new DataView(info.buffer);
  view.setUint32(0, 0x5856, true);
  [16, 16, 16].forEach((count, axis) => view.setUint32(12 + axis * 4, count, true));
  [1, 1, 1].forEach((size, axis) => view.setFloat32(24 + axis * 4, size, true));
  const files = new Map<string, Uint8Array>([
    [`${FOLDER}Info.bin`, info],
    [`${FOLDER}vhead.bin`, new Uint8Array(1)],
    [`${FOLDER}vbody.bin`, new Uint8Array(0)],
    [`${FOLDER}ehead.bin`, new Uint8Array(1)],
    [`${FOLDER}ebody.bin`, new Uint8Array(0)],
  ]);
  if (floor) {
    const chunk = new Uint8Array(512 * 8);
    for (let cell = 0; cell < 512; cell++) {
      if (((cell >> 3) & 7) < 2) {
        chunk.set([255, 7, 7], cell * 8);
      }
    }
    const compressed = compressZstd(chunk);
    const body = new Uint8Array(4 + compressed.length);
    new DataView(body.buffer).setUint32(0, compressed.length, true);
    body.set(compressed, 4);
    files.set(`${FOLDER}vhead.bin`, Uint8Array.of(0x80));
    files.set(`${FOLDER}vbody.bin`, body);
  }
  return files;
}

const PILLAR: CylinderShape = { shape: "cylinder", centerX: 8, centerZ: 8, baseY: 0, height: 10, radius: 3, innerRadius: 0, material: "Rock" };

test("a baked cylinder fills its cells with its material, and its crossings sit where its surface is", () => {
  const field = new GroundField(sourceOf(fieldFiles(false)), FOLDER);
  const changed = bakeShapes(field, [{ shape: PILLAR, material: 5 }], [0, 0, 0]);
  assert.ok(changed > 0);
  // Cell 7 is inside: its middle is at 7.5, which is 0.5 from the axis. A cell at 5 m from the axis is outside.
  assert.equal(field.densityOf([7, 4, 7]), 255);
  assert.equal(field.materialOf([7, 4, 7]), 5);
  assert.equal(field.densityOf([13, 4, 7]), 0);
  // The pillar has a radius of 3 m. Along +X, the cells 9 and 10 are inside, 1.5 m and 2.5 m from the axis, and the
  // cell 11 is outside, at 3.5 m. So the surface goes through the edge of the cell 10, halfway.
  assert.equal(field.crossingOf([9, 4, 7], 0), 0);
  const crossing = field.crossingOf([10, 4, 7], 0);
  assert.ok(crossing !== 0);
  assert.ok(Math.abs((crossing >> 1) / 127 - 0.5) < 0.1, `t = ${(crossing >> 1) / 127}`);
});

test("written and read back, the field holds the cylinder, meshed in its material", () => {
  const field = new GroundField(sourceOf(fieldFiles(false)), FOLDER);
  bakeShapes(field, [{ shape: PILLAR, material: 1 }], [0, 0, 0]);
  const files = fieldFiles(false);
  for (const [path, data] of field.files()) {
    files.set(path, data);
  }
  // The pillar is in the four chunks of the bottom. It is 10 high, so it also goes in the four chunks above. All
  // eight have something.
  assert.equal(files.get(`${FOLDER}vhead.bin`)?.[0], 0xff);
  const read = new GroundField(sourceOf(files), FOLDER);
  assert.equal(read.densityOf([8, 5, 8]), 255);
  const { parts } = readFieldMesh(sourceOf(files), { scene: "TestScene", field: "field", materials: ["Air", "Rock"], maxSamples: 1_000_000 });
  assert.deepEqual(parts.map((part) => part.material), ["Rock"]);
  const ys = parts.flatMap((part) => [...part.positions].filter((_, index) => index % 3 === 1));
  assert.ok(Math.max(...ys) > 9 && Math.max(...ys) < 11, `top ${Math.max(...ys)}`);
});

test("the shape is joined to the terrain: denser cells keep their material, and an untouched field writes nothing", () => {
  const untouched = new GroundField(sourceOf(fieldFiles(true)), FOLDER);
  assert.equal(untouched.files().size, 0);
  const field = new GroundField(sourceOf(fieldFiles(true)), FOLDER);
  bakeShapes(field, [{ shape: PILLAR, material: 5 }], [0, 0, 0]);
  // The full cells of the floor stay a floor, even in the pillar. The pillar is above it.
  assert.equal(field.materialOf([7, 0, 7]), 7);
  assert.equal(field.materialOf([1, 1, 1]), 7);
  assert.equal(field.materialOf([7, 4, 7]), 5);
  // Both sides of this place are inside, the floor and the pillar. So the surface does not cross it.
  assert.equal(field.crossingOf([7, 1, 7], 1), 0);
});

test("the field's corner places the shape: a cylinder outside the field changes nothing", () => {
  const field = new GroundField(sourceOf(fieldFiles(false)), FOLDER);
  assert.equal(bakeShapes(field, [{ shape: PILLAR, material: 5 }], [100, 0, 0]), 0);
  assert.equal(field.files().size, 0);
});
