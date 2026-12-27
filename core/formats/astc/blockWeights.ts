/**
 * The weights of a block of an ASTC picture. The weight of a pixel says how much of the second colour it has, from 0 to
 * 64.
 *
 * The block has a grid of weights, which can be smaller than the block. The weight of a pixel is then a mix of the four
 * points of the grid around it.
 */

import { Bits, reversedBlock } from "./bits.ts";
import type { BlockMode } from "./blockMode.ts";
import { readPackedNumbers } from "./packedNumbers.ts";
import { weightValue } from "./unpackedValues.ts";

/** The number of weights in the grid, for all its planes. */
export function weightCount({ weightsX, weightsY, twoPlanes }: BlockMode): number {
  return weightsX * weightsY * (twoPlanes ? 2 : 1);
}

/** The weights of the pixels, for each plane. */
export function readPixelWeights(block: Uint8Array, mode: BlockMode, width: number, height: number): Uint8Array[] {
  // The weights start at the end of the block, and go backwards.
  const numbers = readPackedNumbers(new Bits(reversedBlock(block)), 0, weightCount(mode), mode.weightRange);
  const weights = numbers.map((number) => weightValue(number, mode.weightRange));
  if (!mode.twoPlanes) {
    return [spreadWeights(weights, mode, width, height)];
  }
  // The weights of the two planes alternate.
  return [0, 1].map((plane) => spreadWeights(weights.filter((_, index) => index % 2 === plane), mode, width, height));
}

/** Where a pixel is in the grid along an axis, in 16ths of the distance between two points. */
function placeInGrid(pixel: number, pixels: number, points: number): number {
  const step = Math.floor((1024 + Math.floor(pixels / 2)) / Math.max(1, pixels - 1));
  return (step * pixel * (points - 1) + 32) >> 6;
}

function spreadWeights(grid: readonly number[], { weightsX, weightsY }: BlockMode, width: number, height: number): Uint8Array {
  const weightAt = (x: number, y: number): number => (x < weightsX && y < weightsY ? (grid[x + y * weightsX] ?? 0) : 0);
  const weights = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const placeY = placeInGrid(y, height, weightsY);
    const row = placeY >> 4;
    const afterRow = placeY & 0xf;
    for (let x = 0; x < width; x++) {
      const placeX = placeInGrid(x, width, weightsX);
      const column = placeX >> 4;
      const afterColumn = placeX & 0xf;
      const both = (afterColumn * afterRow + 8) >> 4;
      const sum =
        weightAt(column, row) * (16 - afterColumn - afterRow + both) +
        weightAt(column + 1, row) * (afterColumn - both) +
        weightAt(column, row + 1) * (afterRow - both) +
        weightAt(column + 1, row + 1) * both;
      weights[y * width + x] = (sum + 8) >> 4;
    }
  }
  return weights;
}
