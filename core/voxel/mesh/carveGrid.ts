/**
 * Takes the ground of some pieces away from another one, before it is drawn. In the game, a piece that is an eraser
 * digs the pieces that it goes through.
 */

import { type Affine, affineOf, applyAffine, chainAffine, invertAffine, type Placement } from "../../geometry/affine.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { DensityGrid } from "./densityGrid.ts";

export interface Eraser {
  /** One grid for each material. */
  readonly grids: readonly DensityGrid[];
  readonly placement: Placement;
}

/**
 * How full the ground is at a point, from 0 to 1. It is worked out from the eight samples around the point. Out of the
 * grid, there is no ground.
 */
export function sampleDensity({ size, values, origin, step }: DensityGrid, point: Vector3): number {
  const x = (point[0] - origin[0]) / step;
  const y = (point[1] - origin[1]) / step;
  const z = (point[2] - origin[2]) / step;
  if (x < 0 || y < 0 || z < 0 || x > size[0] - 1 || y > size[1] - 1 || z > size[2] - 1) {
    return 0;
  }
  const lowX = Math.min(size[0] - 2, Math.floor(x));
  const lowY = Math.min(size[1] - 2, Math.floor(y));
  const lowZ = Math.min(size[2] - 2, Math.floor(z));
  if (lowX < 0 || lowY < 0 || lowZ < 0) {
    return values[0] ?? 0;
  }
  const valueAt = (sampleX: number, sampleY: number, sampleZ: number): number => values[sampleX + size[0] * (sampleY + size[1] * sampleZ)] ?? 0;
  const mix = (low: number, high: number, share: number): number => low * (1 - share) + high * share;
  const alongX = (sampleY: number, sampleZ: number): number => mix(valueAt(lowX, sampleY, sampleZ), valueAt(lowX + 1, sampleY, sampleZ), x - lowX);
  const alongY = (sampleZ: number): number => mix(alongX(lowY, sampleZ), alongX(lowY + 1, sampleZ), y - lowY);
  return mix(alongY(lowZ), alongY(lowZ + 1), z - lowZ);
}

/** Makes a copy of a grid without the ground that the erasers take away. */
export function carveGrid(grid: DensityGrid, placement: Placement, erasers: readonly Eraser[]): DensityGrid {
  const { size, origin, step } = grid;
  const toMap = affineOf(placement);
  const placedErasers = erasers.map((eraser) => ({ grids: eraser.grids, toEraser: chainAffine(toMap, invertAffine(affineOf(eraser.placement))) }));
  const values = new Float32Array(grid.values);
  let index = 0;
  for (let z = 0; z < size[2]; z++) {
    for (let y = 0; y < size[1]; y++) {
      for (let x = 0; x < size[0]; x++, index++) {
        const amount = values[index] ?? 0;
        if (amount > 0) {
          values[index] = Math.min(amount, 1 - erasedAt(placedErasers, [origin[0] + x * step, origin[1] + y * step, origin[2] + z * step]));
        }
      }
    }
  }
  return { ...grid, values };
}

/** How much of the ground the erasers take away at a point, from 0 to 1. */
function erasedAt(erasers: readonly { readonly grids: readonly DensityGrid[]; readonly toEraser: Affine }[], point: Vector3): number {
  let erased = 0;
  for (const { grids, toEraser } of erasers) {
    const inEraser = applyAffine(toEraser, point);
    for (const grid of grids) {
      erased = Math.max(erased, sampleDensity(grid, inEraser));
    }
  }
  return erased;
}
