/**
 * The parts of a block of an ASTC picture.
 *
 * A block can have up to four parts, each with its own colours. The format does not write which pixel is in which part:
 * it computes it from a seed that the block gives. This file does the same computation.
 */

import { bitsOf } from "./bits.ts";

/** A block with fewer pixels than this is a small one. */
const SMALL_BLOCK_PIXELS = 31;

/** The part of each pixel of a block, row by row. */
export function partsOfBlock(seed: number, partCount: number, width: number, height: number): Uint8Array {
  const parts = new Uint8Array(width * height);
  if (partCount === 1) {
    return parts;
  }
  const fullSeed = seed + (partCount - 1) * 1024;
  const random = randomNumber(fullSeed);
  const slopes = slopesOf(fullSeed, random, partCount);
  const starts = [14, 10, 6, 2].map((shift) => random >>> shift);
  const zoom = width * height < SMALL_BLOCK_PIXELS ? 2 : 1;
  for (let pixel = 0; pixel < parts.length; pixel++) {
    const x = zoom * (pixel % width);
    const y = zoom * Math.floor(pixel / width);
    const levels = slopes.map(([slopeX, slopeY], part) => (slopeX * x + slopeY * y + (starts[part] ?? 0)) & 0x3f);
    parts[pixel] = levels.indexOf(Math.max(...levels));
  }
  return parts;
}

/** The slopes of each part along X and Y. A pixel is in the part that is the highest there. */
function slopesOf(seed: number, random: number, partCount: number): (readonly [number, number])[] {
  const small = (seed & 2) !== 0 ? 4 : 5;
  const large = partCount === 3 ? 6 : 5;
  const [shiftX, shiftY] = (seed & 1) !== 0 ? [small, large] : [large, small];
  return Array.from({ length: partCount }, (_, part) => {
    const x = bitsOf(random, 8 * part, 4);
    const y = bitsOf(random, 8 * part + 4, 4);
    return [(x * x) >> shiftX, (y * y) >> shiftY];
  });
}

/** A number that looks random. The format fixes each of these steps. */
function randomNumber(seed: number): number {
  let value = seed >>> 0;
  value ^= value >>> 15;
  value = (value - (value << 17)) >>> 0;
  value = (value + (value << 7)) >>> 0;
  value = (value + (value << 4)) >>> 0;
  value ^= value >>> 5;
  value = (value + (value << 16)) >>> 0;
  value ^= value >>> 7;
  value ^= value >>> 3;
  value = (value ^ (value << 6)) >>> 0;
  value ^= value >>> 17;
  return value >>> 0;
}
