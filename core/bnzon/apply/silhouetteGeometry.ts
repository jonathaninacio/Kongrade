/**
 * Makes the voxel shape of a silhouette, from the 3D models of the author.
 *
 * The shape is made around the point that holds it. This point is where the eyes are, or a joint of the body when the
 * silhouette follows that joint.
 */

import type { Matrix4 } from "../../formats/bfres/restPose.ts";
import { readStl } from "../../formats/stl.ts";
import { mapVector, type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import { silhouetteGeometryFiles } from "../../patcher/silhouette/silhouetteActors.ts";
import { LEGS_COLUMN_HEIGHT, LEGS_COLUMN_RADIUS, SILHOUETTE_CELL_SIZE } from "../../patcher/silhouette/silhouetteTypes.ts";
import { readSilhouetteNpc, type SilhouetteNpc } from "../../patcher/silhouette/voxelNpc.ts";
import { buildShapedPieceArchives } from "../../voxel/files/pieceArchives.ts";
import { geometryPathOf, voxelDataPathOf } from "../../voxel/files/voxelPieceFiles.ts";
import { buildMeshPiece } from "../../voxel/models/buildMeshPiece.ts";
import { rotatePoint } from "../turnAround.ts";
import { freeName } from "./freeNames.ts";
import { nameMark } from "./modActorNames.ts";
import type { PatchRun, SilhouetteGeometry } from "./patchRun.ts";
import type { PlacedSilhouette } from "./silhouettes.ts";

type ModelMeshes = Parameters<typeof buildMeshPiece>[0];

/** Makes the shape, or gives the one that the patch has already made for another character. */
export function silhouetteGeometry(run: PatchRun, gameActor: string, silhouette: PlacedSilhouette): SilhouetteGeometry {
  const npc = readSilhouetteNpc(run.source, gameActor);
  checkMaterials(run, gameActor, npc, silhouette);
  const key = geometryKey(npc, silhouette);
  const known = run.silhouettes.get(key);
  if (known !== undefined) {
    return known;
  }
  const { models, materials } = silhouette;
  const name = freeName(run, `KongradeSilhouette${nameMark(run, key)}`, (tried) => [geometryPathOf(tried), voxelDataPathOf(tried)]);
  const isHeld = isHeldByJoint(silhouette);
  const hole = isHeld ? undefined : legsColumn(eyesOf(npc, silhouette), silhouette.rotation);
  const piece = buildMeshPiece(readModels(run, npc, silhouette), SILHOUETTE_CELL_SIZE, { hole });
  const kind = hasColours(materials) ? "Material" : npc.material.kind;
  const { files, sizeTemplates, preloadLine } = silhouetteGeometryFiles(name, buildShapedPieceArchives(name, piece, kind));
  const taken = [...files.keys()].find((path) => run.source.has(path));
  if (taken !== undefined) {
    throw new Error(`the file "${taken}" already exists; a silhouette needs a name of its own.`);
  }
  files.forEach((data, path) => run.newFiles.set(path, data));
  sizeTemplates.forEach((template, path) => run.sizeTemplates.set(path, template));
  const { aabbMin, aabbMax, size } = piece.grid;
  const made = `${models.length} model(s), grid ${size.join("×")}, ${npc.material.name}`;
  const geometry: SilhouetteGeometry = { name, preloadLine, aabbMin, aabbMax, made };
  run.silhouettes.set(key, geometry);
  return geometry;
}

function isHeldByJoint({ follow }: PlacedSilhouette): boolean {
  return follow === "joint";
}

function eyesOf(npc: SilhouetteNpc, { eyesAt }: PlacedSilhouette): Vector3 {
  return eyesAt ?? npc.eyes;
}

function hasColours(materials: PlacedSilhouette["materials"]): boolean {
  return Object.keys(materials ?? {}).length > 0;
}

/**
 * Checks the voxel materials of the models.
 *
 * A shape names its materials in one way: each by its name, or each by its type. The colours of the author are names.
 * So when the body has its material by type, every model must have a colour.
 */
function checkMaterials(run: PatchRun, gameActor: string, { material }: SilhouetteNpc, { materials = {}, models }: PlacedSilhouette): void {
  const missing = Object.values(materials).find((colour) => !run.source.has(`Voxel/VoxelMaterial/${colour}.vmat.zs`));
  if (missing !== undefined) {
    throw new Error(`the game has no voxel material "${missing}" for a silhouette.`);
  }
  if (hasColours(materials) && material.kind !== "Material" && models.some((file) => materials[file] === undefined)) {
    throw new Error(`the body of "${gameActor}" has a material by type (${material.name}): give every model of the silhouette its colour.`);
  }
}

/** A text that is the same for two silhouettes when they have the same shape. */
function geometryKey(npc: SilhouetteNpc, silhouette: PlacedSilhouette): string {
  const { material, body } = npc;
  const { models, materials, rotation } = silhouette;
  const frame = isHeldByJoint(silhouette) ? `joint/${body.joint}/${[...body.matrix].join(",")}` : `${eyesOf(npc, silhouette).join(",")}/${rotation.join(",")}`;
  const files = models.map((file) => `${file}=${materials?.[file] ?? ""}`).join("+");
  return `silhouette/${material.kind}/${material.name}/${frame}/${files}`;
}

/** Reads the models of the package, and puts their points around the point that holds the shape. */
function readModels(run: PatchRun, npc: SilhouetteNpc, silhouette: PlacedSilhouette): ModelMeshes {
  const eyes = eyesOf(npc, silhouette);
  const place = isHeldByJoint(silhouette)
    ? (point: Vector3): Vector3 => pointInJoint(npc.body.matrix, point)
    : (point: Vector3): Vector3 => rotatePoint(mapVector(point, (value, axis) => value - eyes[axis]), silhouette.rotation);
  return silhouette.models.map((file) => {
    const bytes = run.assets.get(file);
    if (bytes === undefined) {
      throw new Error(`the package has no asset "${file}" for the character's silhouette.`);
    }
    const triangles = readStl(bytes).slice();
    for (let at = 0; at < triangles.length; at += 3) {
      triangles.set(place(vectorFrom((axis) => triangles[at + axis] ?? 0)), at);
    }
    return { triangles, material: silhouette.materials?.[file] ?? npc.material.name };
  });
}

/** A point, seen from a joint. The columns of the matrix are the axes of the joint, then its place. */
function pointInJoint(matrix: Matrix4, point: Vector3): Vector3 {
  const columnOf = (column: number): Vector3 => vectorFrom((axis) => matrix[4 * column + axis] ?? 0);
  const place = columnOf(3);
  const from = mapVector(point, (value, axis) => value - place[axis]);
  return vectorFrom((column) => {
    const axis = columnOf(column);
    return (axis[0] * from[0] + axis[1] * from[1] + axis[2] * from[2]) / (axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2);
  });
}

/**
 * The space around the legs, where the shape has no cell. It gives the distance of a point to this space, in metres,
 * which is negative inside.
 *
 * The character stands on a small collision there. ⚠️ A body that touches it pushes the character away.
 */
function legsColumn(eyes: Vector3, rotation: Vector3): (point: Vector3) => number {
  const axes = [rotatePoint([1, 0, 0], rotation), rotatePoint([0, 1, 0], rotation), rotatePoint([0, 0, 1], rotation)] as const;
  return (point) => {
    const [x, y, z] = vectorFrom((index) => {
      const axis = axes[index];
      return axis[0] * point[0] + axis[1] * point[1] + axis[2] * point[2] + eyes[index];
    });
    return Math.max(Math.hypot(x, z) - LEGS_COLUMN_RADIUS, y - LEGS_COLUMN_HEIGHT);
  };
}
