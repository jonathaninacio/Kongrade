/**
 * A rain that adds its material on the ground. The ground under it does not change.
 */

import { cellsFromSignedDistance } from "../../formats/vgeob.ts";
import { joinedDistances, storedDistances } from "../distances.ts";
import { distancesToShapes } from "./dropShapes.ts";
import type { LandedRain } from "./landedRain.ts";
import { type MaterialCells, pieceMetres } from "./rainGround.ts";

/** The part of the drops' shapes that is above the ground becomes the material of the rain. */
export function coatGround({ ground, cellsByMaterial, rain, landings }: LandedRain): MaterialCells {
  const { grid } = ground;
  const toGround = joinedDistances(grid, cellsByMaterial.values());
  const toShapes = distancesToShapes(ground, landings, () => true);
  const coat = storedDistances(grid, cellsByMaterial.get(rain.material));
  for (let index = 0; index < coat.length; index++) {
    const added = Math.max(pieceMetres(ground, toShapes[index] ?? Infinity), -(toGround[index] ?? Infinity));
    coat[index] = Math.min(coat[index] ?? Infinity, added);
  }
  return new Map(cellsByMaterial).set(rain.material, cellsFromSignedDistance(coat, grid.cellSize));
}
