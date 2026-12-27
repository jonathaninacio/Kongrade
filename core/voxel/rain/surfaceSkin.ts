/**
 * The skin of a piece: the cells just under its surface.
 *
 * The game draws the surface with all the materials it finds within one or two cells under it. ⚠️ So a thin coat of
 * grass on stone shows stains of stone. Here the material of the surface fills the whole skin, and the other ones are
 * moved under it.
 */

import { cellsFromSignedDistance } from "../../formats/vgeob.ts";
import { storedDistances } from "../distances.ts";
import { cellCountOf, isInGrid, type NearStep, sampleIndex, stepsAround, type VoxelGrid } from "../voxelGrid.ts";
import type { MaterialCells } from "./rainGround.ts";

/** How thick the skin is, in cells. */
const SURFACE_SKIN_CELLS = 3;

/** The distances of each material of a piece. A material is known by its place in this list. */
type MaterialDistances = readonly Float64Array[];

/** The place of no material. */
const NO_MATERIAL = -1;

export function separateSurfaceMaterials(grid: VoxelGrid, cellsByMaterial: MaterialCells): MaterialCells {
  if (cellsByMaterial.size < 2) {
    return cellsByMaterial;
  }
  const distances = [...cellsByMaterial.values()].map((cells) => storedDistances(grid, cells));
  const isInside = Array.from({ length: cellCountOf(grid) }, (_, index) => distances.some((material) => (material[index] ?? Infinity) <= 0));
  fillSkin(grid, distances, isInside, surfaceMaterials(grid, distances, isInside));
  return new Map([...cellsByMaterial.keys()].map((material, at) => [material, cellsFromSignedDistance(distances[at] ?? new Float64Array(), grid.cellSize)]));
}

/** Visits each sample that is inside the piece. */
function forEachInside(grid: VoxelGrid, isInside: readonly boolean[], visit: (index: number, x: number, y: number, z: number) => void): void {
  const [sizeX, sizeY, sizeZ] = grid.size;
  for (let z = 0; z < sizeZ; z++) {
    for (let y = 0; y < sizeY; y++) {
      for (let x = 0; x < sizeX; x++) {
        const index = sampleIndex(grid, x, y, z);
        if (isInside[index] === true) {
          visit(index, x, y, z);
        }
      }
    }
  }
}

/** The steps to the six samples that touch a sample. */
const TOUCHING_STEPS: readonly NearStep[] = stepsAround(1).filter(({ squaredLength }) => squaredLength === 1);

/**
 * The material of each sample of the surface, and `NO_MATERIAL` for the other samples.
 *
 * ⚠️ A distance close to 0 is not enough to be on the surface: it is also close to 0 where two materials meet inside
 * the piece. A sample of the surface touches a sample outside.
 */
function surfaceMaterials(grid: VoxelGrid, distances: MaterialDistances, isInside: readonly boolean[]): Int8Array {
  const materials = new Int8Array(isInside.length).fill(NO_MATERIAL);
  forEachInside(grid, isInside, (index, x, y, z) => {
    const isOnSurface = TOUCHING_STEPS.some(
      (step) => !isInGrid(grid, x + step.x, y + step.y, z + step.z) || isInside[sampleIndex(grid, x + step.x, y + step.y, z + step.z)] !== true,
    );
    if (isOnSurface) {
      materials[index] = deepestMaterial(distances, index);
    }
  });
  return materials;
}

/** The material that has the sample the deepest inside it. */
function deepestMaterial(distances: MaterialDistances, index: number): number {
  let deepest = NO_MATERIAL;
  let nearest = Infinity;
  distances.forEach((material, at) => {
    const distance = material[index] ?? Infinity;
    if (distance < nearest) {
      nearest = distance;
      deepest = at;
    }
  });
  return deepest;
}

/** The steps from a sample of the skin to the surface. */
const SKIN_STEPS: readonly NearStep[] = stepsAround(SURFACE_SKIN_CELLS).filter(({ squaredLength }) => squaredLength < SURFACE_SKIN_CELLS ** 2);

/** Gives each sample of the skin to the material of the nearest surface. It changes `distances`. */
function fillSkin(grid: VoxelGrid, distances: MaterialDistances, isInside: readonly boolean[], surface: Int8Array): void {
  const skin = SURFACE_SKIN_CELLS * grid.cellSize;
  const surfaceAt = (x: number, y: number, z: number): number =>
    isInGrid(grid, x, y, z) ? (surface[sampleIndex(grid, x, y, z)] ?? NO_MATERIAL) : NO_MATERIAL;
  forEachInside(grid, isInside, (index, x, y, z) => {
    const nearest = SKIN_STEPS.find((step) => surfaceAt(x + step.x, y + step.y, z + step.z) !== NO_MATERIAL);
    if (nearest === undefined) {
      return;
    }
    const depth = Math.sqrt(nearest.squaredLength) * grid.cellSize;
    const owner = surfaceAt(x + nearest.x, y + nearest.y, z + nearest.z);
    distances.forEach((material, at) => {
      const before = material[index] ?? Infinity;
      material[index] = at === owner ? Math.min(before, -depth) : Math.max(before, skin - depth);
    });
  });
}
