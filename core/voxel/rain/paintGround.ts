/**
 * A rain that changes the material of the ground.
 */

import { cellsFromSignedDistance, EMPTY_CELL } from "../../formats/vgeob.ts";
import { storedDistances } from "../distances.ts";
import { distancesToShapes } from "./dropShapes.ts";
import type { LandedRain } from "./landedRain.ts";
import { ANY_MATERIAL } from "./rainfallAreas.ts";
import { type MaterialCells, pieceMetres } from "./rainGround.ts";
import { steepCells } from "./steepGround.ts";

/** The part of the target that is inside the shapes of the drops becomes the material of the rain. */
export function paintGround(landed: LandedRain): MaterialCells {
  const { ground, cellsByMaterial, rain } = landed;
  const { grid } = ground;
  const toShapes = distancesToPaint(landed);
  const painted = storedDistances(grid, cellsByMaterial.get(rain.material));
  const changed = new Map(cellsByMaterial);
  const targets = rain.target === ANY_MATERIAL ? [...cellsByMaterial.keys()].filter((material) => material !== rain.material) : [rain.target];
  for (const target of targets) {
    const kept = storedDistances(grid, cellsByMaterial.get(target));
    for (let index = 0; index < kept.length; index++) {
      const before = kept[index] ?? Infinity;
      const toShape = pieceMetres(ground, toShapes[index] ?? Infinity);
      kept[index] = Math.max(before, -toShape);
      painted[index] = Math.min(painted[index] ?? Infinity, Math.max(before, toShape));
    }
    changed.set(target, cellsFromSignedDistance(kept, grid.cellSize));
  }
  return changed.set(rain.material, cellsFromSignedDistance(painted, grid.cellSize));
}

/** The distances to the shapes, in metres of the map. It is Infinity where the ground is too steep. */
function distancesToPaint({ ground, target, landings, slopeLimit }: LandedRain): Float32Array {
  const distances = distancesToShapes(ground, landings, (index) => (target[index] ?? EMPTY_CELL) !== EMPTY_CELL);
  const isTooSteep = steepCells(ground.grid, target, ground.toPiece, slopeLimit);
  for (let index = 0; index < distances.length; index++) {
    if ((distances[index] ?? Infinity) < Infinity && isTooSteep(index)) {
      distances[index] = Infinity;
    }
  }
  return distances;
}
