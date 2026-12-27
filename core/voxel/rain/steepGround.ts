/**
 * Which cells of a piece are under a ground that is too steep for a rain.
 */

import { EMPTY_CELL, FULL_CELL, type VoxelCells } from "../../formats/vgeob.ts";
import type { Affine } from "../../geometry/affine.ts";
import { DEGREES } from "../../geometry/angles.ts";
import { metresOf } from "../distances.ts";
import { isInGrid, sampleIndex, sampleOfIndex, stepsAround, type VoxelGrid } from "../voxelGrid.ts";

/**
 * The steepest ground that a rain changes when it does not say its own limit, in degrees: everything but the ceilings.
 *
 * It was compared with an island of the game. A limit of 80 degrees leaves bare stone along the edges of the cliffs.
 */
export const MAXIMUM_SLOPE = 90;

/** The calculations round the numbers, so a slope exactly at the limit can seem a little steeper. */
const ROUNDING = 1e-9;

/** Whether a ground is steeper than the limit. `up` is the height of its normal, when the normal is 1 long. */
export function isSteeper(up: number, slopeLimit: number): boolean {
  return up < Math.cos(Math.min(180, Math.max(0, slopeLimit)) * DEGREES) - ROUNDING;
}

/** How far a cell looks for the surface above it, in cells. */
const SURFACE_REACH = 2;

/**
 * Says for each cell of a material whether the ground above it is too steep.
 *
 * A cell takes the slope of the nearest surface. So the paint goes deep enough under a steep ground, and the old
 * material does not show through it. The cells that are far from any surface are never too steep.
 */
export function steepCells(grid: VoxelGrid, cells: VoxelCells, toPiece: Affine, slopeLimit: number): (index: number) => boolean {
  const isNearSurface = (cell: number | undefined): boolean => cell !== undefined && cell !== FULL_CELL && cell !== EMPTY_CELL;
  const steps = stepsAround(SURFACE_REACH);
  const known = new Map<number, boolean>();
  const isSteep = (index: number): boolean => {
    const [x, y, z] = sampleOfIndex(grid, index);
    const surface = steps.find(
      (step) =>
        isInGrid(grid, x + step.x, y + step.y, z + step.z) && isNearSurface(cells[sampleIndex(grid, x + step.x, y + step.y, z + step.z)]),
    );
    return surface !== undefined && isSteeper(heightOfNormal(grid, cells, toPiece, [x + surface.x, y + surface.y, z + surface.z]), slopeLimit);
  };
  return (index) => {
    const answer = known.get(index) ?? isSteep(index);
    known.set(index, answer);
    return answer;
  };
}

/** How much the surface at a sample looks up in the map: 1 for a flat ground, 0 for a wall, -1 for a ceiling. */
function heightOfNormal(grid: VoxelGrid, cells: VoxelCells, toPiece: Affine, [x, y, z]: readonly [number, number, number]): number {
  const distanceAt = (atX: number, atY: number, atZ: number): number =>
    metresOf(isInGrid(grid, atX, atY, atZ) ? (cells[sampleIndex(grid, atX, atY, atZ)] ?? EMPTY_CELL) : EMPTY_CELL, grid.cellSize);
  const slopeX = distanceAt(x + 1, y, z) - distanceAt(x - 1, y, z);
  const slopeY = distanceAt(x, y + 1, z) - distanceAt(x, y - 1, z);
  const slopeZ = distanceAt(x, y, z + 1) - distanceAt(x, y, z - 1);
  // A direction of the surface goes from the piece to the map by the columns of `toPiece`.
  const inMap = [0, 1, 2].map((axis) => (toPiece[axis] ?? 0) * slopeX + (toPiece[axis + 4] ?? 0) * slopeY + (toPiece[axis + 8] ?? 0) * slopeZ);
  const length = Math.hypot(...inMap);
  return length > 0 ? (inMap[1] ?? 0) / length : 1;
}
