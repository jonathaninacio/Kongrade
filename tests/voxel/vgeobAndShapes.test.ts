/**
 * The .vgeob format and the simple shapes: rules checked on invented grids, and round trips on the game's own pieces.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cellsFromSignedDistance,
  decodeVgeob,
  EMPTY_CELL,
  encodeVgeob,
  FULL_CELL,
  roundHalfToEven,
} from "../../core/formats/vgeob.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { getAtPath } from "../../core/bnzon/fieldPath.ts";
import { isBymlScalar } from "../../core/formats/byml/bymlTypes.ts";
import { buildShapedPiece } from "../../core/voxel/shapes.ts";
import { buildShapedPieceArchives } from "../../core/voxel/voxelPieceFiles.ts";
import { cellCountOf, gameOrigin, makeGridAround, samplePosition } from "../../core/voxel/voxelGrid.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("cells far inside are full, far outside are empty, near the surface keep their distance", () => {
  const cells = cellsFromSignedDistance(new Float64Array([5, 0.5, 0, -0.5, -5, -5, 0.5]), 1);
  assert.deepEqual([...cells], [EMPTY_CELL, 64, 0, -64, FULL_CELL, FULL_CELL, 64]);
});

test("rounding sends an exact half to the nearest even number, like the Python prototype", () => {
  assert.deepEqual([2.5, 3.5, -63.5, 63.5, -0.5, 1.2, -1.7].map(roundHalfToEven), [2, 4, -64, 64, 0, 1, -2]);
});

test("a full cell never comes right after an empty one, and the grid never ends on a full cell", () => {
  const cells = cellsFromSignedDistance(new Float64Array([5, -5, -5, 5, -5]), 1);
  assert.deepEqual([...cells], [EMPTY_CELL, -127, FULL_CELL, EMPTY_CELL, -127]);
  encodeVgeob(cells); // must not throw
});

test("encoding then decoding gives the same cells", () => {
  const cells = cellsFromSignedDistance(new Float64Array([3, 0.2, -0.3, -4, -4, -0.1, 2, 2, 0.4, 9]), 1);
  assert.deepEqual(decodeVgeob(encodeVgeob(cells), cells.length), cells);
});

test("an impossible grid (full right after empty) is refused when encoding", () => {
  assert.throws(() => encodeVgeob(new Int16Array([EMPTY_CELL, FULL_CELL, 0])), /explicit cell must stand between/);
});

test("the grid is aligned on the cell size, with two cells of margin before the box and an odd size", () => {
  const grid = makeGridAround([-1.1, 0, 0.3], [1.1, 0.8, 1.5], 0.8);
  assert.deepEqual(grid.aabbMin, [-1.6, 0, 0]);
  // One cell of height is needed: the box takes a second one, as an even grid would be half a cell too low in game.
  assert.deepEqual(grid.aabbMax, [1.6, 1.6, 1.6]);
  assert.deepEqual(grid.size, [9, 7, 7]);
  assert.deepEqual(samplePosition(grid, 2, 2, 2), [-1.6, 0, 0]);
});

test("the game puts every grid of ours where it was built: an odd size, the same centre as its box", () => {
  for (const cellSize of [0.25, 0.5, 0.8, 1, 1.2, 1.5]) {
    for (let height = 1; height < 12; height += 0.7) {
      const grid = makeGridAround([-3.3, -height, 0.2], [height * 2, 1.1, height], cellSize);
      const inGame = gameOrigin(grid.aabbMin, grid.aabbMax, grid.size, cellSize);
      grid.size.forEach((count) => assert.equal(count % 2, 1));
      inGame.forEach((value, axis) => assert.ok(Math.abs(value - (grid.origin[axis] ?? NaN)) < 1e-9, `${cellSize} ${height}`));
    }
  }
});

test("a grid that the game would put elsewhere is refused before it is written", () => {
  const piece = buildShapedPiece([{ shape: "box", minimum: [0, 0, 0], maximum: [4, 2, 2], material: "Rock_Type_00" }], 1);
  buildShapedPieceArchives("BnzTest", piece);
  // The box one cell shorter in height: the same samples, but another centre.
  const { grid } = piece;
  const wrong = { ...piece, grid: { ...grid, aabbMax: [grid.aabbMax[0], grid.aabbMax[1] - 1, grid.aabbMax[2]] as const } };
  assert.throws(() => buildShapedPieceArchives("BnzTest", wrong), /would not be in game where it was built/);
});

test("a cylinder of stone is full at its centre and empty far from it", () => {
  const piece = buildShapedPiece(
    [{ shape: "cylinder", centerX: 0, centerZ: 0, baseY: 0, height: 4, radius: 6, innerRadius: 0, material: "Rock_Type_00" }],
    0.8,
  );
  const cells = piece.cellsByMaterial.get("Rock_Type_00");
  assert.ok(cells !== undefined);
  assert.equal(cells.length, cellCountOf(piece.grid));
  const [sizeX, sizeY] = piece.grid.size;
  const indexOf = (x: number, y: number, z: number) => x + sizeX * (y + sizeY * z);
  const middle = piece.grid.size.map((size) => Math.floor(size / 2));
  assert.equal(cells[indexOf(middle[0] ?? 0, middle[1] ?? 0, middle[2] ?? 0)], FULL_CELL);
  assert.equal(cells[indexOf(0, 0, 0)], EMPTY_CELL);
  encodeVgeob(cells); // a valid .vgeob
});

test("two materials give two grids on the same frame", () => {
  const piece = buildShapedPiece(
    [
      { shape: "box", minimum: [0, 0, 0], maximum: [2, 2, 2], material: "Rock_Type_00" },
      { shape: "box", minimum: [2, 0, 0], maximum: [4, 2, 2], material: "BaseRock_Type_00" },
    ],
    1,
  );
  assert.deepEqual([...piece.cellsByMaterial.keys()], ["BaseRock_Type_00", "Rock_Type_00"]);
});

const configured = openConfiguredRomfs();
/** Game pieces with one or several materials, of different sizes. */
const GAME_PIECES = ["CoreLevelParts00", "RaceLevelParts05", "ForestLevelParts088"];

if ("skipReason" in configured) {
  test("round trip of the game's voxel pieces", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;
  for (const name of GAME_PIECES) {
    test(`decoding then encoding the voxel data of ${name} gives the same bytes`, () => {
      const descriptorArchive = readSarc(romfs.readFile(`Voxel/Geometry/${name}.alsarc.zs`));
      const descriptor = readByml([...descriptorArchive.files.values()][0] ?? new Uint8Array()).root;
      assert.ok(descriptor !== null);
      const size = ["X", "Y", "Z"].map((axis) => {
        const value = getAtPath(descriptor, ["GridNum", axis]);
        assert.ok(isBymlScalar(value));
        return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getInt32(0, true);
      });
      const cellCount = size.reduce((product, value) => product * value, 1);
      const data = readSarc(romfs.readFile(`ObjectData/Voxel/${name}.alsarc.zs`));
      for (const [file, bytes] of data.files) {
        const cells = decodeVgeob(bytes, cellCount);
        const recordCount = new DataView(bytes.buffer, bytes.byteOffset).getUint32(5, true);
        // Some game files hold extra unused bytes after the announced records; the game ignores them, so do we.
        assert.deepEqual(encodeVgeob(cells), bytes.subarray(0, 9 + 9 * recordCount), `${name}/${file}`);
      }
    });
  }
}
