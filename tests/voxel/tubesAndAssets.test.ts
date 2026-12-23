/**
 * Tubes (hollow cylinders), the speed-up of shapes (it must give the same cells as measuring every shape everywhere),
 * and the checks of a piece made from the author's own files.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { cellsFromSignedDistance, FULL_CELL, EMPTY_CELL } from "../../core/formats/vgeob.ts";
import { writeSarc, readSarc } from "../../core/formats/sarc.ts";
import { buildShapedPiece, type Shape } from "../../core/voxel/shapes.ts";
import { cellCountOf, samplePosition } from "../../core/voxel/voxelGrid.ts";
import { readPieceAssets } from "../../core/voxel/pieceAssets.ts";
import { buildShapedPieceArchives, chooseClippingSource } from "../../core/voxel/voxelPieceFiles.ts";

const tube: Shape = {
  shape: "cylinder",
  centerX: 20,
  centerZ: 20,
  baseY: 0,
  height: 8,
  radius: 6,
  innerRadius: 4,
  material: "Seal_Type_00",
};

function cellAt(shapes: readonly Shape[], material: string, point: readonly [number, number, number]): number {
  const piece = buildShapedPiece(shapes, 0.5);
  const cells = piece.cellsByMaterial.get(material);
  assert.ok(cells !== undefined);
  const [sizeX, sizeY, sizeZ] = piece.grid.size;
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const [px, py, pz] = samplePosition(piece.grid, x, y, z);
        const distance = Math.hypot(px - point[0], py - point[1], pz - point[2]);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = cells[x + sizeX * (y + sizeY * z)] ?? 0;
        }
      }
    }
  }
  return best;
}

test("a tube is empty on its axis and full inside its wall", () => {
  assert.equal(cellAt([tube], "Seal_Type_00", [20, 4, 20]), EMPTY_CELL, "the axis is empty");
  assert.equal(cellAt([tube], "Seal_Type_00", [25, 4, 20]), FULL_CELL, "the middle of the wall is full");
  assert.equal(cellAt([tube], "Seal_Type_00", [28, 4, 20]), EMPTY_CELL, "outside the wall is empty");
});

/** The cells of the same piece, measuring every shape at every sample (no speed-up). */
function cellsWithoutSpeedUp(shapes: readonly Shape[], material: string, cellSize: number): Int16Array {
  const piece = buildShapedPiece(shapes, cellSize);
  const distances = new Float64Array(cellCountOf(piece.grid));
  const [sizeX, sizeY, sizeZ] = piece.grid.size;
  const distanceTo = (point: readonly [number, number, number], shape: Shape): number => {
    if (shape.shape === "box") {
      const offsets = [0, 1, 2].map(
        (axis) => Math.abs((point[axis] ?? 0) - ((shape.minimum[axis] ?? 0) + (shape.maximum[axis] ?? 0)) / 2) - ((shape.maximum[axis] ?? 0) - (shape.minimum[axis] ?? 0)) / 2,
      );
      return Math.hypot(...offsets.map((offset) => Math.max(offset, 0))) + Math.min(Math.max(...offsets), 0);
    }
    const fromAxis = Math.hypot(point[0] - shape.centerX, point[2] - shape.centerZ);
    const radial = shape.innerRadius > 0
      ? Math.abs(fromAxis - (shape.radius + shape.innerRadius) / 2) - (shape.radius - shape.innerRadius) / 2
      : fromAxis - shape.radius;
    const vertical = Math.abs(point[1] - (shape.baseY + shape.height / 2)) - shape.height / 2;
    return Math.hypot(Math.max(radial, 0), Math.max(vertical, 0)) + Math.min(Math.max(radial, vertical), 0);
  };
  let index = 0;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const point = samplePosition(piece.grid, x, y, z);
        distances[index++] = Math.min(...shapes.filter((shape) => shape.material === material).map((shape) => distanceTo(point, shape)));
      }
    }
  }
  return cellsFromSignedDistance(distances, cellSize);
}

test("measuring each shape only near its box gives exactly the cells of measuring everything everywhere", () => {
  const shapes: Shape[] = [
    tube,
    { ...tube, innerRadius: 6, radius: 7.5, material: "Rock_Type_00" },
    { ...tube, baseY: 3, height: 1.6, innerRadius: 5.8, radius: 9, material: "Rock_Type_00" },
    { shape: "box", minimum: [30, 0, 18], maximum: [33, 5, 22], material: "Rock_Type_00" },
    { shape: "box", minimum: [2, 1, 1], maximum: [3.3, 2.1, 4], material: "Seal_Type_00" },
  ];
  const piece = buildShapedPiece(shapes, 0.8);
  for (const material of ["Rock_Type_00", "Seal_Type_00"]) {
    assert.deepEqual(piece.cellsByMaterial.get(material), cellsWithoutSpeedUp(shapes, material, 0.8), material);
  }
});

test("nothing hidden in the author's own files reaches the game: its files are written again from what was read", () => {
  const archives = buildShapedPieceArchives("MyRock", buildShapedPiece([{ ...tube, material: "Rock_Type_00" }], 0.8));
  const withPayload = (archive: Uint8Array): Uint8Array => new Uint8Array(Buffer.concat([archive, Buffer.from("HIDDEN PAYLOAD")]));
  const read = readPieceAssets("MyRock", withPayload(archives.geometryArchive), withPayload(archives.voxelDataArchive));
  assert.deepEqual(read, readPieceAssets("MyRock", archives.geometryArchive, archives.voxelDataArchive));
  assert.ok(![read.geometryArchive, read.voxelDataArchive].some((archive) => Buffer.from(archive).includes("HIDDEN")));
});

test("a piece made from the author's own files is checked, then given with the same content", () => {
  const archives = buildShapedPieceArchives("MyRock", buildShapedPiece([{ ...tube, material: "Rock_Type_00" }], 0.8));
  const read = readPieceAssets("MyRock", archives.geometryArchive, archives.voxelDataArchive);
  assert.deepEqual(read.geometryArchive, archives.geometryArchive);
  assert.deepEqual(read.voxelDataArchive, archives.voxelDataArchive);
  assert.deepEqual(read.aabbMin, archives.aabbMin.map((value) => Math.fround(value)));

  assert.throws(() => readPieceAssets("OtherName", archives.geometryArchive, archives.voxelDataArchive), /must hold exactly one file/);
  assert.throws(() => readPieceAssets("MyRock", archives.voxelDataArchive, archives.voxelDataArchive), /must hold exactly one file/);
  assert.throws(() => readPieceAssets("MyRock", new Uint8Array([1, 2, 3]), archives.voxelDataArchive), /not a valid archive/);
  const voxels = readSarc(archives.voxelDataArchive).files;
  const broken = writeSarc(new Map([...voxels].map(([name, data]) => [name, data.slice(0, 12)])));
  assert.throws(() => readPieceAssets("MyRock", archives.geometryArchive, broken), /broken "Rock_Type_00.vgeob"/);
});

test("a description built to explode while it is read is refused", () => {
  // Written byte by byte (our writer would expand it): 40 lists, each holding the next one twice. Read as a tree,
  // these 660 bytes would be 2^40 lists.
  const levels = 40;
  const bytes = new Uint8Array(16 + 16 * levels + 4);
  const view = new DataView(bytes.buffer);
  bytes.set([0x59, 0x42, 7, 0]);
  view.setUint32(12, 16, true);
  for (let level = 0; level < levels; level++) {
    const offset = 16 + 16 * level;
    view.setUint32(offset, 0xc0 | (2 << 8), true);
    bytes.set([0xc0, 0xc0], offset + 4);
    view.setUint32(offset + 8, offset + 16, true);
    view.setUint32(offset + 12, offset + 16, true);
  }
  view.setUint32(16 + 16 * levels, 0xc0, true);
  const geometry = writeSarc(new Map([["Bomb.al__gen__VoxelGeometry.bgyml", bytes]]));
  assert.throws(() => readPieceAssets("Bomb", geometry, geometry), /more than 200 lists and objects/);
});

test("a big piece outside the large visibility box is refused instead of disappearing in game", () => {
  assert.equal(chooseClippingSource([2.4, 0, 8], [61.6, 340, 61.6]), "ForestLevelParts146");
  assert.throws(() => chooseClippingSource([-30, 0, -30], [30, 340, 30]), /fits in no visibility box/);
});
