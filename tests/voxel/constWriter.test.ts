/**
 * Shapes baked into a precomputed field (core/voxel/constWriter.ts), on a small field made here: the cells, the edges,
 * the chunks kept or created, and the field read back as the viewer reads the game's.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { compressZstd } from "../../core/formats/zstd.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { ConstField } from "../../core/voxel/constWriter.ts";
import { readVoxelFieldParts } from "../../core/voxel/voxelConst.ts";
import type { CylinderShape } from "../../core/voxel/shapes.ts";

const FOLDER = "Voxel/Const/TestScene/field/";

/** A source over a map of files. */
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

/** A field of 16 × 16 × 16 cells of 1 m (2 × 2 × 2 chunks); with `floor`, chunk 0 holds a full floor at y 0–1. */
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
  const field = new ConstField(sourceOf(fieldFiles(false)), FOLDER);
  const changed = field.bake([{ shape: PILLAR, material: 5 }], [0, 0, 0]);
  assert.ok(changed > 0);
  // The axis (cell 7, middle at 7.5: 0.5 from the axis) is inside, a cell 5 m from the axis is outside.
  assert.equal(field.density(7, 4, 7), 255);
  assert.equal(field.material(7, 4, 7), 5);
  assert.equal(field.density(13, 4, 7), 0);
  // Along +X from cell 9 (middle 9.5, 1.5 m from the axis, inside) to 10 (2.5 m, inside) to 11 (3.5 m, outside):
  // the crossing is on the edge from cell 10, halfway (the surface at 3 m).
  assert.equal(field.crossing(9, 4, 7, 0), 0);
  const crossing = field.crossing(10, 4, 7, 0);
  assert.ok(crossing !== 0);
  assert.ok(Math.abs((crossing >> 1) / 127 - 0.5) < 0.1, `t = ${(crossing >> 1) / 127}`);
});

test("written and read back, the field holds the cylinder, meshed in its material", () => {
  const field = new ConstField(sourceOf(fieldFiles(false)), FOLDER);
  field.bake([{ shape: PILLAR, material: 1 }], [0, 0, 0]);
  const files = fieldFiles(false);
  for (const [path, data] of field.files()) {
    files.set(path, data);
  }
  // The pillar spans the four chunks of the bottom half (y 0–10 reaches into chunks y 1 too): all eight are set.
  assert.equal(files.get(`${FOLDER}vhead.bin`)?.[0], 0xff);
  const read = new ConstField(sourceOf(files), FOLDER);
  assert.equal(read.density(8, 5, 8), 255);
  const { parts } = readVoxelFieldParts(sourceOf(files), "TestScene", "field", ["Air", "Rock"], 1_000_000);
  assert.deepEqual(parts.map((part) => part.material), ["Rock"]);
  const ys = parts.flatMap((part) => [...part.positions].filter((_, index) => index % 3 === 1));
  assert.ok(Math.max(...ys) > 9 && Math.max(...ys) < 11, `top ${Math.max(...ys)}`);
});

test("the shape is joined to the terrain: denser cells keep their material, and an untouched field writes nothing", () => {
  const untouched = new ConstField(sourceOf(fieldFiles(true)), FOLDER);
  assert.equal(untouched.files().size, 0);
  const field = new ConstField(sourceOf(fieldFiles(true)), FOLDER);
  field.bake([{ shape: PILLAR, material: 5 }], [0, 0, 0]);
  // The floor's full cells (255) stay floor, even inside the pillar; above it, the pillar.
  assert.equal(field.material(7, 0, 7), 7);
  assert.equal(field.material(1, 1, 1), 7);
  assert.equal(field.material(7, 4, 7), 5);
  // Between the floor and the pillar, both inside: no crossing.
  assert.equal(field.crossing(7, 1, 7, 1), 0);
});

test("the field's corner places the shape: a cylinder outside the field changes nothing", () => {
  const field = new ConstField(sourceOf(fieldFiles(false)), FOLDER);
  assert.equal(field.bake([{ shape: PILLAR, material: 5 }], [100, 0, 0]), 0);
  assert.equal(field.files().size, 0);
});
