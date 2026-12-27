/**
 * The mode of a block of an ASTC picture. It says how many weights the block has, and how they are written.
 */

import { bit, bitsOf } from "./bits.ts";
import { RANGES } from "./packedNumbers.ts";

export interface BlockMode {
  /** The weights are a grid, which can have fewer points than the block has pixels. */
  readonly weightsX: number;
  readonly weightsY: number;
  /** True: one channel of the colour has weights of its own. */
  readonly twoPlanes: boolean;
  /** How many values a weight can have. */
  readonly weightRange: number;
}

/** Reads a mode. Null: the format does not use this one. */
export function readBlockMode(mode: number): BlockMode | null {
  const hasLowBits = bitsOf(mode, 0, 2) !== 0;
  const size = hasLowBits ? usualGridSize(mode) : otherGridSize(mode);
  // One kind of grid uses these two bits for its size.
  const usesHighBits = !hasLowBits && bitsOf(mode, 7, 2) === 2;
  const highRange = usesHighBits ? 0 : bit(mode, 9);
  const twoPlanes = !usesHighBits && bit(mode, 10) === 1;
  const rangeLevel = (bitsOf(mode, hasLowBits ? 0 : 2, 2) << 1) | bit(mode, 4);
  // The format keeps the first two levels for later: no block has them.
  const weightRange = rangeLevel < 2 ? undefined : RANGES[rangeLevel - 2 + 6 * highRange];
  return size === null || weightRange === undefined ? null : { weightsX: size[0], weightsY: size[1], twoPlanes, weightRange };
}

type GridSize = readonly [number, number];

/** The names `a` and `b` are the ones of the description of the format. */
function usualGridSize(mode: number): GridSize {
  const a = bitsOf(mode, 5, 2);
  const b = bitsOf(mode, 7, 2);
  switch (bitsOf(mode, 2, 2)) {
    case 0:
      return [b + 4, a + 2];
    case 1:
      return [b + 8, a + 2];
    case 2:
      return [a + 2, b + 8];
    default:
      return bit(mode, 8) === 1 ? [bit(mode, 7) + 2, a + 2] : [a + 2, bit(mode, 7) + 6];
  }
}

function otherGridSize(mode: number): GridSize | null {
  const a = bitsOf(mode, 5, 2);
  switch (bitsOf(mode, 7, 2)) {
    case 0:
      return [12, a + 2];
    case 1:
      return [a + 2, 12];
    case 2:
      return [a + 6, bitsOf(mode, 9, 2) + 6];
    default:
      return ([[6, 10], [10, 6]] as const)[a] ?? null;
  }
}
