/**
 * Reads a picture that is compressed in the BC4 format. It has only one value for each pixel. The game uses it for a
 * few opacity textures.
 *
 * A block has two values of 8 bits, then a number of 3 bits for each pixel, which chooses one of eight values. The six
 * other values are mixes of the first two. When the first value is not greater than the second, there are only four
 * mixes, then 0 and 255.
 */

import { drawSmallBlocks } from "./smallBlocks.ts";

/** Values at the same distance from each other, between two values. */
function mixes(first: number, second: number, count: number): number[] {
  const steps = count + 1;
  return Array.from({ length: count }, (_, index) => Math.round(((steps - index - 1) * first + (index + 1) * second) / steps));
}

/** The eight values of a block. */
export function bc4Palette(first: number, second: number): readonly number[] {
  return first > second ? [first, second, ...mixes(first, second, 6)] : [first, second, ...mixes(first, second, 4), 0, 255];
}

/**
 * Reads a picture. It gives 4 bytes for each pixel, row by row: the value three times, as a grey, then a full opacity.
 */
export function decodeBc4(blocks: Uint8Array, width: number, height: number): Uint8Array {
  return drawSmallBlocks("BC4", blocks, width, height, (block) => {
    const palette = bc4Palette(block.getUint8(0), block.getUint8(1));
    // The numbers of the 16 pixels take 48 bits. The first 8 pixels are in the first half.
    const halves = [block.getUint32(2, true) & 0xffffff, block.getUint32(4, true) >>> 8];
    return (pixel) => {
      const half = halves[pixel >> 3] ?? 0;
      const value = palette[(half >> (3 * (pixel % 8))) & 0b111] ?? 0;
      return [value, value, value, 255];
    };
  });
}
