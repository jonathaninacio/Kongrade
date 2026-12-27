/**
 * Draws the ground of a level: the fields that the game computed in advance (see `fieldFiles.ts`), as triangles with
 * their materials.
 */

import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { reductionFor } from "../mesh/densityGrid.ts";
import { blocksOf, buildSurfaceNet, type TriangleMesh } from "../mesh/surfaceNet.ts";
import { type AveragedGround, averageGround } from "./averageGround.ts";
import { CELL_FILES, chunkFilePaths, fieldFolder, readChunkFiles, readFieldShape, SURFACE_FILES } from "./fieldFiles.ts";
import type { VoxelFieldPart } from "./groundMeshTypes.ts";
import { readSurfacePlanes } from "./readSurfacePlanes.ts";

/** What to draw. */
export interface FieldMeshRequest {
  readonly scene: string;
  /** The Id of the field in the map. */
  readonly field: string;
  /** The names of the materials of the scene (see `readMaterialTable`). */
  readonly materials: readonly string[];
  /** The most samples that the grid can have. A field with more cells is drawn with less detail. */
  readonly maxSamples: number;
}

/** A cell without a material has this number. */
const NO_MATERIAL = 0;
const NEAR_STEPS = [-1, 0, 1] as const;

/** Draws a field. The positions start from its corner. `reduction` is how many cells became one along each axis. */
export function readFieldMesh(
  source: GameFileSource,
  { scene, field, materials, maxSamples }: FieldMeshRequest,
): { parts: VoxelFieldPart[]; reduction: number } {
  const folder = fieldFolder(scene, field);
  const shape = readFieldShape(source, folder);
  const reduction = reductionFor(shape.cells, maxSamples);
  const step = shape.cellSize * reduction;
  const ground = averageGround(readChunkFiles(source, folder, CELL_FILES), shape, reduction);
  const paths = chunkFilePaths(folder, SURFACE_FILES);
  const hasSurface = source.has(paths.head) && source.has(paths.body);
  const planes = hasSurface ? readSurfacePlanes(readChunkFiles(source, folder, SURFACE_FILES), shape, blocksOf(ground), step) : undefined;
  const mesh = buildSurfaceNet({ size: ground.size, values: ground.amounts, origin: [-step / 2, -step / 2, -step / 2], step }, planes);
  const parts = [...trianglesByMaterial(mesh, ground, step)].map(([material, corners]) => ({
    material: materials[material] ?? `Material${material}`,
    ...meshOfCorners(mesh, corners),
  }));
  return { parts, reduction };
}

/** The corners of the triangles of each material, three by three. */
function trianglesByMaterial({ positions, indices }: TriangleMesh, ground: AveragedGround, step: number): Map<number, number[]> {
  const triangles = new Map<number, number[]>();
  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    const corners: Vector3 = [indices[triangle] ?? 0, indices[triangle + 1] ?? 0, indices[triangle + 2] ?? 0];
    const middle = vectorFrom((axis) => corners.reduce((sum, corner) => sum + (positions[corner * 3 + axis] ?? 0), 0) / 3);
    const material = materialAt(ground, middle, step);
    const others = triangles.get(material);
    if (others === undefined) {
      triangles.set(material, [...corners]);
    } else {
      others.push(...corners);
    }
  }
  return triangles;
}

/** The material of the ground at a point of its surface. */
function materialAt(ground: AveragedGround, point: Vector3, step: number): number {
  const { size, materials, votes } = ground;
  const nearest = vectorFrom((axis) => Math.min(size[axis] - 1, Math.max(0, Math.round((point[axis] + step / 2) / step))));
  const block = nearest[0] + size[0] * (nearest[1] + size[1] * nearest[2]);
  const material = materials[block] ?? NO_MATERIAL;
  return material === NO_MATERIAL || votes[block] === 0 ? materialAround(ground, block, material) : material;
}

/**
 * The material of the blocks around a block that has no surface: it is empty, or it is the rock that is under the
 * ground. The block that is the most sure of its material gives it. When none has a surface, `ownMaterial` is kept, or
 * the fullest block gives it.
 */
function materialAround({ size, amounts, materials, votes }: AveragedGround, block: number, ownMaterial: number): number {
  let mostVotes = 0;
  let surest = ownMaterial;
  let mostGround = 0;
  let fullest = ownMaterial;
  // The blocks on the sides of the grid are empty, so a step out of the grid never finds a material.
  for (const z of NEAR_STEPS) {
    for (const y of NEAR_STEPS) {
      for (const x of NEAR_STEPS) {
        const near = block + x + size[0] * (y + size[1] * z);
        if ((votes[near] ?? 0) > mostVotes) {
          mostVotes = votes[near] ?? 0;
          surest = materials[near] ?? NO_MATERIAL;
        }
        if ((amounts[near] ?? 0) > mostGround) {
          mostGround = amounts[near] ?? 0;
          fullest = materials[near] ?? NO_MATERIAL;
        }
      }
    }
  }
  return mostVotes === 0 && surest === NO_MATERIAL ? fullest : surest;
}

/** A mesh with only the triangles that have these corners, and only the vertices that they use. */
function meshOfCorners({ positions }: TriangleMesh, corners: readonly number[]): TriangleMesh {
  const newNumbers = new Map<number, number>();
  const usedPositions: number[] = [];
  const indices = Uint32Array.from(corners, (vertex) => {
    const known = newNumbers.get(vertex);
    if (known !== undefined) {
      return known;
    }
    const added = newNumbers.size;
    newNumbers.set(vertex, added);
    usedPositions.push(positions[vertex * 3] ?? 0, positions[vertex * 3 + 1] ?? 0, positions[vertex * 3 + 2] ?? 0);
    return added;
  });
  return { positions: Float32Array.from(usedPositions), indices };
}
