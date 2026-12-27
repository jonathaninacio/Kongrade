/**
 * The noises that make the bumps of a block. A noise gives a number from 0 to 1 at each point of space, always the same
 * one.
 *
 * - "value": each point of a lattice has a number, and the noise goes smoothly from one to the other. It makes soft
 *   bumps.
 * - "perlin": each point of the lattice has a slope. It makes waves.
 * - "worley": each cell of the lattice has one point, and the noise is the distance to the nearest one. It looks like
 *   cut stone.
 *
 * The editor and the patcher must find the same numbers, so only simple operations are used.
 */

import type { Vector3 } from "../../geometry/vector3.ts";

export const RELIEF_NOISES = ["value", "perlin", "worley"] as const;
export type ReliefNoise = (typeof RELIEF_NOISES)[number];

/** A noise is added several times. Each layer has smaller bumps than the one before, and half of its strength. */
const LAYER_COUNT = 4;
/** What is added to the seed for the next layer. */
const LAYER_SEED_STEP = 1013;

type Noise = (x: number, y: number, z: number, seed: number) => number;

const NOISES: Record<ReliefNoise, Noise> = { value: valueNoise, perlin: perlinNoise, worley: worleyNoise };

/** The noise of a block at a point. `size` is the width of its largest bumps, in metres. */
export function reliefNoise(noise: ReliefNoise, point: Vector3, size: number, seed: number): number {
  const noiseAt = NOISES[noise];
  let total = 0;
  let totalStrength = 0;
  let strength = 1;
  for (let layer = 0; layer < LAYER_COUNT; layer++) {
    const frequency = (1 + layer) / size;
    total += strength * noiseAt(point[0] * frequency, point[1] * frequency, point[2] * frequency, seed + layer * LAYER_SEED_STEP);
    totalStrength += strength;
    strength /= 2;
  }
  return total / totalStrength;
}

/**
 * A number from 0 to 1 that seems random, but is always the same for a point of the lattice. `channel` gives other
 * numbers for the same point.
 */
function hash(x: number, y: number, z: number, seed: number, channel = 0): number {
  // These numbers have no meaning. They only mix the bits well, and must never change: the shape of the bumps depends
  // on them.
  let bits = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f);
  bits ^= Math.imul(seed | 0, 0x165667b1) ^ Math.imul(channel + 1, 0x27d4eb2d);
  bits = Math.imul(bits ^ (bits >>> 15), 0x2c1b3c6d);
  bits = Math.imul(bits ^ (bits >>> 12), 0x297a2d39);
  bits ^= bits >>> 15;
  return (bits >>> 0) / 2 ** 32;
}

/** Goes from 0 to 1 as `t` does, but slowly at both ends. */
function smooth(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/**
 * The value of a point of the lattice. `fromX`, `fromY` and `fromZ` go from this point to the point that is asked for.
 */
type LatticeValue = (x: number, y: number, z: number, fromX: number, fromY: number, fromZ: number) => number;

/** Mixes the values of the eight points of the lattice that are around a point. */
function mixAround(x: number, y: number, z: number, valueAt: LatticeValue): number {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const cellZ = Math.floor(z);
  const inX = x - cellX;
  const inY = y - cellY;
  const inZ = z - cellZ;
  const mixX = smooth(inX);
  const mixY = smooth(inY);
  const at = (stepX: number, stepY: number, stepZ: number): number =>
    valueAt(cellX + stepX, cellY + stepY, cellZ + stepZ, inX - stepX, inY - stepY, inZ - stepZ);
  const layer = (stepZ: number): number => mix(mix(at(0, 0, stepZ), at(1, 0, stepZ), mixX), mix(at(0, 1, stepZ), at(1, 1, stepZ), mixX), mixY);
  return mix(layer(0), layer(1), smooth(inZ));
}

function valueNoise(x: number, y: number, z: number, seed: number): number {
  return mixAround(x, y, z, (latticeX, latticeY, latticeZ) => hash(latticeX, latticeY, latticeZ, seed));
}

/** The slopes that a point of the lattice can have: from the middle of a cube to the middle of each of its edges. */
const SLOPES: readonly Vector3[] = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

function perlinNoise(x: number, y: number, z: number, seed: number): number {
  const value = mixAround(x, y, z, (latticeX, latticeY, latticeZ, fromX, fromY, fromZ) => {
    const slope = SLOPES[Math.floor(hash(latticeX, latticeY, latticeZ, seed) * SLOPES.length)];
    return slope === undefined ? 0 : slope[0] * fromX + slope[1] * fromY + slope[2] * fromZ;
  });
  // The value goes from about -1 to 1.
  return Math.min(1, Math.max(0, (value + 1) / 2));
}

function worleyNoise(x: number, y: number, z: number, seed: number): number {
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const cellZ = Math.floor(z);
  let nearest = Infinity;
  for (let nearZ = cellZ - 1; nearZ <= cellZ + 1; nearZ++) {
    for (let nearY = cellY - 1; nearY <= cellY + 1; nearY++) {
      for (let nearX = cellX - 1; nearX <= cellX + 1; nearX++) {
        const toX = nearX + hash(nearX, nearY, nearZ, seed, 1) - x;
        const toY = nearY + hash(nearX, nearY, nearZ, seed, 2) - y;
        const toZ = nearZ + hash(nearX, nearY, nearZ, seed, 3) - z;
        nearest = Math.min(nearest, toX * toX + toY * toY + toZ * toZ);
      }
    }
  }
  return Math.min(1, Math.sqrt(nearest));
}
