/**
 * Makes the voxels of an imported model, as the game will show them. The Voxelize page and Create draw the same ones.
 */

import { isSameList } from "../../../core/lists.ts";
import { buildMeshPiece } from "../../../core/voxel/models/buildMeshPiece.ts";
import type { ImportedModel } from "../document/importedModel.ts";
import { decodeTriangles } from "../document/modelTriangles.ts";
import type { PieceMeshData } from "./modelTypes.ts";
import { buildShapedPieceMesh } from "./shapedPieceMesh.ts";

type VoxelizedModel = Pick<ImportedModel, "name" | "elements" | "cellSize">;

/** What the shape of the voxels depends on. */
interface VoxelShape {
  readonly cellSize: number;
  readonly triangles: readonly string[];
  /** For each part, the number of its material. The parts that have the same material are joined. */
  readonly groups: readonly number[];
}

/** How many models keep their voxels. A large model takes a second or more, so its voxels are not made twice. */
const MODELS_KEPT = 8;
/** The voxels made last, from the oldest. In each mesh, a material has the number of its group for a name. */
const kept: { readonly shape: VoxelShape; readonly mesh: PieceMeshData }[] = [];

/** Another name or other materials do not change the shape, so the voxels are the same. Too many voxels are an error. */
export function importedModelMesh(model: VoxelizedModel): PieceMeshData {
  const slots = [...new Set(model.elements.map(({ material }) => material))];
  const shape: VoxelShape = {
    cellSize: model.cellSize,
    triangles: model.elements.map(({ triangles }) => triangles),
    groups: model.elements.map(({ material }) => slots.indexOf(material)),
  };
  const mesh = kept.find((made) => isSameShape(made.shape, shape))?.mesh ?? makeMesh(shape);
  return { ...mesh, geometry: model.name, materials: mesh.materials.map((part) => ({ ...part, name: slots[Number(part.name)] ?? "" })) };
}

function makeMesh(shape: VoxelShape): PieceMeshData {
  const parts = shape.triangles.map((triangles, index) => ({ triangles: decodeTriangles(triangles), material: String(shape.groups[index]) }));
  const mesh = buildShapedPieceMesh("", buildMeshPiece(parts, shape.cellSize));
  kept.push({ shape, mesh });
  kept.splice(0, kept.length - MODELS_KEPT);
  return mesh;
}

function isSameShape(first: VoxelShape, second: VoxelShape): boolean {
  return first.cellSize === second.cellSize && isSameList(first.groups, second.groups) && isSameList(first.triangles, second.triangles);
}
