/**
 * The textures of the game: the order of their blocks, and the formats ASTC, BC1 and BC4.
 *
 * The tests with the game check that the blocks of a picture go together. When a block is at a wrong place or badly
 * read, its edges show.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeAstc } from "../../core/formats/astc/astc.ts";
import { decodeAstcBlock } from "../../core/formats/astc/astcBlock.ts";
import { packedSize } from "../../core/formats/astc/packedNumbers.ts";
import { type BlockGrid, blockLinearPlace, levelColumnHeight, rowsFromBlockLinear } from "../../core/formats/textures/blockLinear.ts";
import { bc1Palette, decodeBc1 } from "../../core/formats/textures/decodeBc1.ts";
import { bc4Palette, decodeBc4 } from "../../core/formats/textures/decodeBc4.ts";
import { readBntx } from "../../core/formats/textures/readBntx.ts";
import { readTextureLevel } from "../../core/formats/textures/textureLevel.ts";
import { TEXTURE_NAME_PATTERN } from "../../editor/viewer/materials/gameTextures.ts";
import { testsOnGame } from "../support/gameFiles.ts";

/** Puts the blocks of a picture in the order of the console. It is the opposite of `rowsFromBlockLinear`. */
function toBlockLinear(rows: Uint8Array, grid: BlockGrid, columnHeight: number): Uint8Array {
  const { wide, tall, bytesPerBlock } = grid;
  const groupsAcross = Math.ceil((wide * bytesPerBlock) / 64);
  const columnsDown = Math.ceil(tall / (8 * columnHeight));
  const stored = new Uint8Array(columnsDown * columnHeight * groupsAcross * 512);
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const from = (y * wide + x) * bytesPerBlock;
      stored.set(rows.subarray(from, from + bytesPerBlock), blockLinearPlace(grid, x, y, columnHeight));
    }
  }
  return stored;
}

test("a picture put in the order of the console, then in rows, comes back", () => {
  const cases: readonly (readonly [BlockGrid, number])[] = [
    [{ wide: 64, tall: 64, bytesPerBlock: 16 }, 8],
    [{ wide: 16, tall: 8, bytesPerBlock: 16 }, 1],
    [{ wide: 100, tall: 40, bytesPerBlock: 4 }, 2],
  ];
  for (const [grid, columnHeight] of cases) {
    const rows = new Uint8Array(grid.wide * grid.tall * grid.bytesPerBlock).map((_, index) => (index * 31 + 7) & 0xff);
    assert.deepEqual(rowsFromBlockLinear(toBlockLinear(rows, grid, columnHeight), grid, columnHeight), rows);
  }
});

test("inside a group, the bits of the row and of the column are mixed", () => {
  // One group: 4 blocks of 16 bytes across, and 8 down.
  const grid = { wide: 4, tall: 8, bytesPerBlock: 16 };
  const firstColumn = Array.from({ length: 8 }, (_, y) => blockLinearPlace(grid, 0, y, 1) / 16);
  assert.deepEqual(firstColumn, [0, 1, 2, 3, 8, 9, 10, 11]);
  const firstRow = Array.from({ length: 4 }, (_, x) => blockLinearPlace(grid, x, 0, 1) / 16);
  assert.deepEqual(firstRow, [0, 4, 16, 20]);
});

test("a small level has smaller columns", () => {
  assert.equal(levelColumnHeight(64, 8), 8);
  assert.equal(levelColumnHeight(16, 8), 2);
  assert.equal(levelColumnHeight(1, 8), 1);
});

test("an ASTC block can have only one colour", () => {
  const block = new Uint8Array(16);
  block[0] = 0xfc;
  block[1] = 0xfd;
  for (let index = 2; index < 8; index++) {
    block[index] = 0xff;
  }
  const rgba = [0x1234, 0x8000, 0xff00, 0xffff];
  rgba.forEach((value, channel) => {
    block[8 + channel * 2] = value & 0xff;
    block[9 + channel * 2] = value >> 8;
  });
  const texels = decodeAstcBlock(block, 8, 8, false);
  assert.deepEqual([...texels.subarray(0, 4)], [0x12, 0x80, 0xff, 0xff]);
  assert.deepEqual([...texels.subarray(63 * 4, 64 * 4)], [0x12, 0x80, 0xff, 0xff]);
});

test("an ASTC block with a way of reading that the format keeps for later is refused: it is magenta", () => {
  const block = Uint8Array.from(Buffer.from("104a44823b7839a776ed3f2c14eccaf6", "hex"));
  const texels = decodeAstcBlock(block, 12, 12, false);
  for (let pixel = 0; pixel < 144; pixel++) {
    assert.deepEqual([...texels.subarray(4 * pixel, 4 * pixel + 4)], [255, 0, 255, 255]);
  }
});

test("packed numbers take the number of bits that the format says", () => {
  assert.equal(packedSize(64, 2), 64);
  assert.equal(packedSize(5, 3), 8);
  assert.equal(packedSize(3, 5), 7);
  assert.equal(packedSize(10, 12), 36);
});

testsOnGame("the game's terrain textures decode", ({ romfs }) => {
  test("the game's terrain textures decode without seams at the block edges", () => {
    for (const name of ["Rock000", "Grass000", "BaseRock006"]) {
      const texture = readBntx(romfs.readFile(`Tex/${name}_Alb.bntx.zs`));
      assert.equal(texture.format.kind, "astc");
      const { format, width, height } = texture;
      const plain = readTextureLevel(texture, 0).blocks;
      const rgba = decodeAstc(plain, { width, height, blockWidth: format.blockWidth, blockHeight: format.blockHeight, srgb: format.srgb });
      // The difference between two pixels side by side is about the same on both sides of a block's edge as
      // inside a block.
      let edge = 0;
      let inside = 0;
      let edges = 0;
      let insides = 0;
      for (let y = 0; y < height - 1; y++) {
        for (let x = 0; x < width - 1; x++) {
          const here = (y * width + x) * 4;
          for (const [next, onEdge] of [[here + 4, x % 8 === 7], [here + width * 4, y % 8 === 7]] as const) {
            const difference = Math.abs((rgba[here] ?? 0) - (rgba[next] ?? 0)) + Math.abs((rgba[here + 1] ?? 0) - (rgba[next + 1] ?? 0));
            if (onEdge) {
              edge += difference;
              edges++;
            } else {
              inside += difference;
              insides++;
            }
          }
        }
      }
      const ratio = edge / edges / (inside / insides);
      assert.ok(ratio < 2.2, `${name}: block edges stand out (${ratio.toFixed(2)} times the usual difference)`);
    }
  });
});

test("BC1: four colours when the first is greater, else three and a transparent black", () => {
  const four = bc1Palette(0xf800, 0x001f);
  assert.deepEqual(four[0], [255, 0, 0, 255]);
  assert.deepEqual(four[1], [0, 0, 255, 255]);
  assert.deepEqual(four[2], [170, 0, 85, 255]);
  const three = bc1Palette(0x001f, 0xf800);
  assert.deepEqual(three[2], [128, 0, 128, 255]);
  assert.deepEqual(three[3], [0, 0, 0, 0]);
});

test("BC1: each pixel takes its 2-bit index, row by row", () => {
  // One block with red and blue. Its first row is blue, and the rest is red.
  const block = new Uint8Array([0x00, 0xf8, 0x1f, 0x00, 0x55, 0x00, 0x00, 0x00]);
  const rgba = decodeBc1(block, 4, 4);
  assert.deepEqual([...rgba.subarray(0, 4)], [0, 0, 255, 255]);
  assert.deepEqual([...rgba.subarray(4 * 4, 4 * 4 + 4)], [255, 0, 0, 255]);
});

test("texture names: single dots are allowed, paths are not", () => {
  assert.ok(TEXTURE_NAME_PATTERN.test("DonkeyKongBody_Alb.0"));
  assert.ok(TEXTURE_NAME_PATTERN.test("Rock189_Alb"));
  for (const name of ["../secret", "a..b", ".hidden", "a/b", "a\b", ""]) {
    assert.ok(!TEXTURE_NAME_PATTERN.test(name), name);
  }
});

test("BC4: eight values when the first is greater, else six, then 0 and 255", () => {
  assert.deepEqual(bc4Palette(255, 0), [255, 0, 219, 182, 146, 109, 73, 36]);
  assert.deepEqual(bc4Palette(0, 255), [0, 255, 51, 102, 153, 204, 0, 255]);
});

test("BC4: each pixel takes its 3-bit index; the value goes to red, green and blue", () => {
  // The two values are 200 and 10. The first pixel has 10, and the other ones have 200.
  const block = new Uint8Array([200, 10, 0x01, 0, 0, 0, 0, 0]);
  const rgba = decodeBc4(block, 4, 4);
  assert.deepEqual([...rgba.subarray(0, 4)], [10, 10, 10, 255]);
  assert.deepEqual([...rgba.subarray(4, 8)], [200, 200, 200, 255]);
});
