/**
 * The noises that give the Write / Erase / Dig blocks their relief, after the three space-domain
 * noises of particle generation (Value, Perlin and Worley noise; a paper the user gave): each from 0 to 1, in 3D, and
 * layered as its "fractal noise" with the frequency INCREMENT strategy (layer i at f·(1 + i), its weight halved each
 * time: doubling the frequency gives "hedgehog" shapes, the paper says).
 *
 *  - Value: random values at the lattice's points, smoothly blended (soft round bumps).
 *  - Perlin: random gradients at the lattice's points (waves, more natural).
 *  - Worley: one random feature point per lattice cell; the distance to the nearest (F1): cells, like cut stone.
 *
 * Plain arithmetic on 32-bit integers and doubles: the editor's Bake and the patcher get the same numbers.
 */

export const RELIEF_NOISES = ["value", "perlin", "worley"] as const;
/** The relief's layers of noise, always 4. */
export const RELIEF_LAYERS = 4;
export type ReliefNoise = (typeof RELIEF_NOISES)[number];

/** An integer hash of a lattice point, a seed and a channel, to [0, 1). */
function hash(x: number, y: number, z: number, seed: number, channel = 0): number {
  let h = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f) ^ Math.imul(seed | 0, 0x165667b1) ^ Math.imul(channel + 1, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Smooth from 0 to 1 (quintic: no seams in the surface). */
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Blends the 8 corners of the lattice cell holding (x, y, z): `corner` gives a corner's value. */
function blend(x: number, y: number, z: number, corner: (cx: number, cy: number, cz: number, dx: number, dy: number, dz: number) => number): number {
  const [x0, y0, z0] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - x0, y - y0, z - z0];
  const [tx, ty, tz] = [fade(fx), fade(fy), fade(fz)];
  const at = (i: number, j: number, k: number): number => corner(x0 + i, y0 + j, z0 + k, fx - i, fy - j, fz - k);
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), tx), mix(at(0, 1, 0), at(1, 1, 0), tx), ty),
    mix(mix(at(0, 0, 1), at(1, 0, 1), tx), mix(at(0, 1, 1), at(1, 1, 1), tx), ty),
    tz,
  );
}

/** Value noise, 0 to 1. */
function valueNoise(x: number, y: number, z: number, seed: number): number {
  return blend(x, y, z, (cx, cy, cz) => hash(cx, cy, cz, seed));
}

/** Perlin's 12 gradients (the cube's edge middles). */
const GRADIENTS: readonly (readonly [number, number, number])[] = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

/** Perlin noise, made 0 to 1 (its values stay within about ±1). */
function perlinNoise(x: number, y: number, z: number, seed: number): number {
  const value = blend(x, y, z, (cx, cy, cz, dx, dy, dz) => {
    const [gx, gy, gz] = GRADIENTS[Math.floor(hash(cx, cy, cz, seed) * 12)] ?? [1, 1, 0];
    return gx * dx + gy * dy + gz * dz;
  });
  return Math.min(1, Math.max(0, (value + 1) / 2));
}

/** Worley noise (F1, one feature point per cell), 0 to 1 (a distance of 1 cell or more: 1). */
function worleyNoise(x: number, y: number, z: number, seed: number): number {
  const [x0, y0, z0] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let nearest = Infinity;
  for (let k = -1; k <= 1; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const [cx, cy, cz] = [x0 + i, y0 + j, z0 + k];
        const dx = cx + hash(cx, cy, cz, seed, 1) - x;
        const dy = cy + hash(cx, cy, cz, seed, 2) - y;
        const dz = cz + hash(cx, cy, cz, seed, 3) - z;
        nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz);
      }
    }
  }
  return Math.min(1, Math.sqrt(nearest));
}

const NOISES: Record<ReliefNoise, (x: number, y: number, z: number, seed: number) => number> = {
  value: valueNoise,
  perlin: perlinNoise,
  worley: worleyNoise,
};

/**
 * The relief's noise at `point` (metres), 0 to 1: 4 layers of `noise` (fewer were of little
 * use), the first of features about `size`
 * metres across, layer i at (1 + i) times its frequency and half the weight of the one before.
 */
export function reliefNoise(noise: ReliefNoise, point: readonly [number, number, number], size: number, seed: number): number {
  const read = NOISES[noise];
  let total = 0;
  let weight = 0;
  let amplitude = 1;
  for (let layer = 0; layer < RELIEF_LAYERS; layer++) {
    const frequency = (1 + layer) / size;
    total += amplitude * read(point[0] * frequency, point[1] * frequency, point[2] * frequency, seed + layer * 1013);
    weight += amplitude;
    amplitude /= 2;
  }
  return total / weight;
}
