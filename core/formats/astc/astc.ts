/**
 * Reads a picture that is compressed in the ASTC format. The textures of the game's ground are in this format, and most
 * graphics cards of computers cannot read it.
 *
 * It follows the public description of the format, in the "Khronos Data Format Specification".
 */

import { decodeAstcBlock } from "./astcBlock.ts";
import { BLOCK_BYTES } from "./bits.ts";

/** The size of a picture, in pixels, and how it is compressed. */
export interface AstcPicture {
  readonly width: number;
  readonly height: number;
  /** The size of its blocks, in pixels. */
  readonly blockWidth: number;
  readonly blockHeight: number;
  /** True: it has the usual colours of a screen. */
  readonly srgb: boolean;
}

/** Reads a picture. It gives 4 bytes for each pixel (red, green, blue and opacity), row by row. */
export function decodeAstc(data: Uint8Array, { width, height, blockWidth, blockHeight, srgb }: AstcPicture): Uint8Array {
  const pixels = new Uint8Array(4 * width * height);
  let next = 0;
  for (let top = 0; top < height; top += blockHeight) {
    for (let left = 0; left < width; left += blockWidth) {
      const block = decodeAstcBlock(data.subarray(next, next + BLOCK_BYTES), blockWidth, blockHeight, srgb);
      next += BLOCK_BYTES;
      // The last blocks can go past the edges of the picture.
      const rowBytes = 4 * Math.min(blockWidth, width - left);
      for (let row = 0; row < Math.min(blockHeight, height - top); row++) {
        const from = 4 * row * blockWidth;
        pixels.set(block.subarray(from, from + rowBytes), 4 * ((top + row) * width + left));
      }
    }
  }
  return pixels;
}
