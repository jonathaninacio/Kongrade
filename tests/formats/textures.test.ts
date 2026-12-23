/**
 * The game's textures: the Switch's block linear order, and the ASTC decoder. The tests on the real game check that
 * the decoded blocks join up (a wrong order or a wrong decoder makes visible seams at every block edge).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeAstc, decodeAstcBlock, iseBitCount } from "../../core/formats/astc.ts";
import { readBntx } from "../../core/formats/bntx.ts";
import { bc1Palette, decodeBc1 } from "../../core/formats/bc1.ts";
import { bc4Palette, decodeBc4 } from "../../core/formats/bc4.ts";
import { TEXTURE_NAME_PATTERN } from "../../editor/viewer/gameTextures.ts";
import { deswizzle, levelBlockHeight, swizzle } from "../../core/formats/tegraSwizzle.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("block linear order: swizzled then deswizzled gives the image back", () => {
  for (const [wide, tall, bytes, blockHeight] of [[64, 64, 16, 8], [16, 8, 16, 1], [100, 40, 4, 2]] as const) {
    const plain = new Uint8Array(wide * tall * bytes).map((_, index) => (index * 31 + 7) & 0xff);
    assert.deepEqual(deswizzle(swizzle(plain, wide, tall, bytes, blockHeight), wide, tall, bytes, blockHeight), plain);
  }
});

test("block linear order: inside a GOB, rows go first, then 16-byte columns", () => {
  // One GOB of 16-byte elements (4 wide, 8 tall): element (x, y) is stored at sector y0 + 2·y1 + 4·x0 + 8·y2 + 16·x1.
  const plain = new Uint8Array(4 * 8 * 16);
  for (let index = 0; index < 32; index++) {
    plain[index * 16] = index;
  }
  const stored = swizzle(plain, 4, 8, 16, 1);
  const sectorOf = (x: number, y: number): number => (y & 1) | (((y >> 1) & 1) << 1) | ((x & 1) << 2) | (((y >> 2) & 1) << 3) | (((x >> 1) & 1) << 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 4; x++) {
      assert.equal(stored[sectorOf(x, y) * 16], y * 4 + x, `element (${x}, ${y})`);
    }
  }
});

test("smaller levels use smaller block heights", () => {
  assert.equal(levelBlockHeight(64, 3), 8);
  assert.equal(levelBlockHeight(16, 3), 2);
  assert.equal(levelBlockHeight(1, 3), 1);
});

test("an ASTC void-extent block is one colour", () => {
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

test("integer sequence sizes follow the specification", () => {
  assert.equal(iseBitCount(64, 2), 64);
  assert.equal(iseBitCount(5, 3), 8);
  assert.equal(iseBitCount(3, 5), 7);
  assert.equal(iseBitCount(10, 12), 36);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the game's terrain textures decode", { skip: configured.skipReason }, () => {});
} else {
  test("the game's terrain textures decode without seams at the block edges", () => {
    for (const name of ["Rock000", "Grass000", "BaseRock006"]) {
      const texture = readBntx(configured.romfs.readFile(`Tex/${name}_Alb.bntx.zs`));
      assert.equal(texture.format.kind, "astc");
      const { format, width, height } = texture;
      const wide = Math.ceil(width / format.blockWidth);
      const tall = Math.ceil(height / format.blockHeight);
      const plain = deswizzle(texture.levels[0] ?? new Uint8Array(), wide, tall, format.bytesPerBlock, levelBlockHeight(tall, texture.blockHeightLog2));
      const rgba = decodeAstc(plain, width, height, format.blockWidth, format.blockHeight, format.srgb);
      // Differences between neighbouring pixels: across a block edge, about the same as inside a block.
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
}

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
  // One block: red and blue; the first row is index 1 (blue), the rest index 0 (red).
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
  // Values 200 and 10; pixel 0 takes index 1 (10), the others index 0 (200).
  const block = new Uint8Array([200, 10, 0x01, 0, 0, 0, 0, 0]);
  const rgba = decodeBc4(block, 4, 4);
  assert.deepEqual([...rgba.subarray(0, 4)], [10, 10, 10, 255]);
  assert.deepEqual([...rgba.subarray(4, 8)], [200, 200, 200, 255]);
});
