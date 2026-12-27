/**
 * Builds a character made of voxels, as the game shows it at rest: its body, its eyes, its legs and what it wears,
 * together in one model.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import type { BfresSkeleton } from "../../../core/formats/bfres/modelTypes.ts";
import { boneWorldMatrices, type Matrix4 } from "../../../core/formats/bfres/restPose.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { ArchiveFiles } from "../../../core/voxel/materials/materialFiles.ts";
import type { NpcBody } from "../characters/gameNpcList.ts";
import { modelNameOf, readActorPack } from "./actorSettings.ts";
import { buildObjectModel, readGameModel } from "./buildObjectModel.ts";
import { movedPoints } from "./modelRestPose.ts";
import type { ObjectModelData, ObjectModelPart, PieceMeshData } from "./modelTypes.ts";
import { isVoxelNpcPack, shapeOfNpc, voxelNpcBody } from "./voxelNpcBody.ts";
import { hiddenBonesOfPart, jointsOfBody, jointsOfPart, type NpcPart, partsOfNpc } from "./voxelNpcParts.ts";

/** Gives the place of the first of these joints that the skeleton has. Undefined: it has none of them. */
type JointFinder = (names: readonly string[]) => Matrix4 | undefined;

/** A character that cannot be read has no parts, and says why. `pieceMesh` gives the mesh of a voxel piece. */
export function buildVoxelNpcModel(source: GameFileSource, actor: string, stage: string, pieceMesh: (piece: string) => PieceMeshData): ObjectModelData {
  try {
    return { name: actor, parts: partsOfCharacter(source, actor, stage, pieceMesh), problem: null };
  } catch (error: unknown) {
    return { name: actor, parts: [], problem: errorMessage(error) };
  }
}

function partsOfCharacter(source: GameFileSource, actor: string, stage: string, pieceMesh: (piece: string) => PieceMeshData): ObjectModelPart[] {
  const files = readActorPack(source, actor);
  if (files === null) {
    throw new Error(`The game has no actor "${actor}".`);
  }
  const body = isVoxelNpcPack(files) ? voxelNpcBody(source, files, stage) : null;
  if (body === null) {
    throw new Error(`"${actor}" has no voxel body.`);
  }
  const skeleton = readSkeleton(source, files, actor);
  if (skeleton === undefined) {
    throw new Error(`"${actor}" has no skeleton.`);
  }
  const jointAt = jointFinder(skeleton);
  const shape = shapeOfNpc(files);
  const bodyPlace = jointAt(jointsOfBody(shape));
  if (bodyPlace === undefined) {
    throw new Error(`The skeleton of "${actor}" has no place for a body.`);
  }
  const mesh = pieceMesh(body.geometry);
  if (mesh.problem !== null) {
    throw new Error(mesh.problem);
  }
  const worn = partsOfNpc(files, actor).flatMap((part) => drawPart(source, part, jointAt(jointsOfPart(part, shape)), body));
  return [...drawBody(mesh, bodyPlace, body), ...worn];
}

function readSkeleton(source: GameFileSource, files: ArchiveFiles, actor: string): BfresSkeleton | undefined {
  const model = modelNameOf(files, actor);
  return model === null ? undefined : readGameModel(source, model)?.skeleton;
}

function jointFinder(skeleton: BfresSkeleton): JointFinder {
  const worlds = boneWorldMatrices(skeleton);
  const joints = skeleton.bones.map(({ name }) => name);
  return (names) => {
    const name = names.find((candidate) => joints.includes(candidate));
    return name === undefined ? undefined : worlds[joints.indexOf(name)];
  };
}

function drawBody({ materials }: PieceMeshData, place: Matrix4, { geometry, material: gameMaterial }: NpcBody): ObjectModelPart[] {
  return materials.map(({ name, positions, indices }) => ({
    shape: geometry,
    material: name,
    ...movedPoints({ positions, normals: null }, place),
    textureCoordinates: null,
    colorTexture: null,
    opacityTexture: null,
    renderMode: "opaque",
    faces: "front",
    terrainMaterial: true,
    gameMaterial,
    indices,
  }));
}

/**
 * The parts of the model that look like the ground, such as the legs, take the material of the body. A part that cannot
 * be read is left out.
 */
function drawPart(source: GameFileSource, { actor }: NpcPart, place: Matrix4 | undefined, body: NpcBody): ObjectModelPart[] {
  const files = place === undefined ? null : readActorPack(source, actor);
  const model = files === null ? null : modelNameOf(files, actor);
  if (place === undefined || model === null) {
    return [];
  }
  const { parts } = buildObjectModel(source, model, 0, hiddenBonesOfPart(source, model));
  return parts.map((part) => ({ ...part, ...movedPoints(part, place), gameMaterial: part.terrainMaterial ? body.material : null }));
}
