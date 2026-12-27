/**
 * Makes a voxel piece from the blocks of an author.
 *
 * The blocks that add the same material are joined. Then each block that erases or digs takes its shape away from them.
 */

import { cellsFromSignedDistance, type VoxelCells } from "../../formats/vgeob.ts";
import { affineOf, applyAffine } from "../../geometry/affine.ts";
import { boxAroundBoxes } from "../../geometry/box.ts";
import { cutShape, joinShape } from "../distances.ts";
import { distancesByMaterial } from "../models/buildMeshPiece.ts";
import type { MeshElement } from "../models/meshElement.ts";
import { cellCountOf, checkGridSize, forEachSampleNear, makeGridAround, type VoxelGrid } from "../voxelGrid.ts";
import type { VoxelPiece } from "../voxelPiece.ts";
import { meshOf, solidBounds, solidMeasure } from "./solidDistance.ts";
import type { Solid } from "./solidTypes.ts";

/** The distances to the models of the piece, by material. Each model is measured once, on the whole grid. */
type ModelDistances = ReadonlyMap<Solid, ReadonlyMap<string, Float64Array>>;

/** Makes the piece. Its grid is around the blocks that add ground: the other ones change nothing farther than that. */
export function buildSolidPiece(solids: readonly Solid[], cellSize: number): VoxelPiece {
  const writes = solids.filter(({ effect }) => effect === "write");
  if (writes.length === 0) {
    throw new Error("A piece made of solids needs at least one Write solid.");
  }
  const cuts = solids.filter(({ effect }) => effect !== "write");
  const grid = makeGridAround(boxAroundBoxes(writes.map(solidBounds)), cellSize);
  const materials = [...new Set(writes.flatMap(materialsOf))].sort();
  checkGridSize(grid, materials.length);
  const models: ModelDistances = new Map(solids.filter(isModel).map((solid) => [solid, distancesByMaterial(placedElements(solid), grid)]));
  const wholeModels = new Map(cuts.filter(isModel).map((cut) => [cut, joinedModel(models.get(cut))]));
  const cellsOf = (material: string): VoxelCells => {
    const distances = new Float64Array(cellCountOf(grid)).fill(Infinity);
    writes.forEach((solid) => addSolid(distances, grid, solid, material, models));
    cuts.filter((cut) => cut.effect === "erase" || cut.material === material).forEach((cut) => cutSolid(distances, grid, cut, wholeModels.get(cut)));
    return cellsFromSignedDistance(distances, cellSize);
  };
  return { grid, cellsByMaterial: new Map(materials.map((material) => [material, cellsOf(material)])) };
}

function isModel({ form }: Solid): boolean {
  return form === "model";
}

/** The materials that a block adds. A model can have several. */
function materialsOf(solid: Solid): string[] {
  return isModel(solid) ? meshOf(solid).map(({ material }) => material) : [solid.material];
}

/** The parts of a model, moved to their place in the piece. */
function placedElements(solid: Solid): MeshElement[] {
  const toPiece = affineOf({ position: solid.center, rotation: solid.rotation, scale: solid.size });
  return meshOf(solid).map(({ triangles, material }) => {
    const placed = new Float32Array(triangles.length);
    for (let at = 0; at < placed.length; at += 3) {
      placed.set(applyAffine(toPiece, [triangles[at] ?? 0, triangles[at + 1] ?? 0, triangles[at + 2] ?? 0]), at);
    }
    return { triangles: placed, material };
  });
}

/** The distances to all the parts of a model, whatever their material. */
function joinedModel(distances: ReadonlyMap<string, Float64Array> | undefined): Float64Array | undefined {
  const [first, ...others] = distances?.values() ?? [];
  const joined = first?.slice();
  if (joined !== undefined) {
    others.forEach((other) => joinShape(joined, other));
  }
  return joined;
}

/** Joins a block to the ground of a material. A block of another material changes nothing. */
function addSolid(distances: Float64Array, grid: VoxelGrid, solid: Solid, material: string, models: ModelDistances): void {
  if (isModel(solid)) {
    const model = models.get(solid)?.get(material);
    if (model !== undefined) {
      joinShape(distances, model);
    }
  } else if (solid.material === material) {
    const measure = solidMeasure(solid);
    forEachSampleNear(grid, solidBounds(solid), (index, point) => {
      distances[index] = Math.min(distances[index] ?? Infinity, measure(point));
    });
  }
}

/** Takes the shape of a block away from the ground. `model` has the distances of a block that is a model. */
function cutSolid(distances: Float64Array, grid: VoxelGrid, cut: Solid, model: Float64Array | undefined): void {
  if (model !== undefined) {
    cutShape(distances, model);
    return;
  }
  const measure = solidMeasure(cut);
  forEachSampleNear(grid, solidBounds(cut), (index, point) => {
    distances[index] = Math.max(distances[index] ?? Infinity, -measure(point));
  });
}
