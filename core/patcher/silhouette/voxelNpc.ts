/**
 * Reads what a silhouette needs to know of the voxel character that it is for: where its eyes and its body are, and the
 * material of its body.
 */

import type { BfresSkeleton } from "../../formats/bfres/modelTypes.ts";
import { readBfres } from "../../formats/bfres/readBfres.ts";
import { boneWorldMatrices, jointPosition, type Matrix4 } from "../../formats/bfres/restPose.ts";
import { fieldOf, itemsOf } from "../../formats/byml/bymlEdits.ts";
import { readByml } from "../../formats/byml/bymlReader.ts";
import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { readSarc } from "../../formats/sarc.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import type { VoxelMaterialKind } from "../../voxel/files/pieceArchives.ts";
import { componentSettingOf, type GameActor, openGameActor, requireComponent } from "../actors/gameActor.ts";
import { EYES_JOINT, VOXEL_PARTS, VOXEL_SHAPE } from "./silhouetteTypes.ts";

/** The shape of a character whose settings do not name one. */
const USUAL_SHAPE = "Default";

export interface SilhouetteNpc {
  /** Where its eyes are, from its feet, when it does not move. */
  readonly eyes: Vector3;
  readonly material: { readonly name: string; readonly kind: VoxelMaterialKind };
  /** The joint that holds its body, and the matrix of this joint when the character does not move. */
  readonly body: { readonly joint: string; readonly matrix: Matrix4 };
}

/**
 * The settings of the body of a voxel character. The other actors are refused, and the characters that have several
 * voxel parts too.
 */
export function bodyOf(game: GameActor): BymlHash {
  const parts = componentSettingOf(game, VOXEL_PARTS);
  if (parts === null || componentSettingOf(game, VOXEL_SHAPE) === null) {
    throw new Error(`"${game.name}" is not a voxel NPC: only a copy of one can have a silhouette of its own.`);
  }
  const map = parts.root.entries.get("VoxelPartsMap");
  const body = fieldOf(map, "Body");
  if (!isBymlHash(map) || !isBymlHash(body) || map.entries.size !== 1) {
    throw new Error(`"${game.name}" does not have one voxel part, its body: it cannot have a silhouette of the mod.`);
  }
  return body;
}

export function readSilhouetteNpc(source: GameFileSource, gameActor: string): SilhouetteNpc {
  const game = openGameActor(source, gameActor);
  // Refuses an actor that is not a voxel character.
  bodyOf(game);
  const named = requireComponent(game, VOXEL_SHAPE).root.entries.get("VoxelShape");
  const shape = typeof named === "string" && named !== "" ? named : USUAL_SHAPE;
  const material = bodyMaterial(source, gameActor, shape);
  const skeleton = skeletonOf(source, game);
  const eyes = skeleton === undefined ? null : jointPosition(skeleton, EYES_JOINT);
  if (skeleton === undefined || eyes === null) {
    throw new Error(`the skeleton of "${gameActor}" has no joint "${EYES_JOINT}" to hold a silhouette.`);
  }
  const joint = `Spine_${shape}`;
  const matrix = boneWorldMatrices(skeleton)[skeleton.bones.findIndex((bone) => bone.name === joint)];
  if (matrix === undefined) {
    throw new Error(`the skeleton of "${gameActor}" has no joint "${joint}" to hold its body.`);
  }
  return { eyes, material, body: { joint, matrix } };
}

/** The material of a body of the game. The game can also choose a body at random, and such a body has no file. */
function bodyMaterial(source: GameFileSource, gameActor: string, shape: string): SilhouetteNpc["material"] {
  const geometry = `VoxelBody${shape}`;
  const path = `Voxel/Geometry/${geometry}.alsarc.zs`;
  if (!source.has(path)) {
    throw new Error(`the body of "${gameActor}" ("${shape}") is not one of the game's own: copy another voxel NPC, such as "Npc2VoxelTalkerDefault".`);
  }
  const description = readSarc(source.readFile(path)).files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`);
  const root = description === undefined ? undefined : (readByml(description).root ?? undefined);
  const [material] = itemsOf(fieldOf(root, "MaterialList"));
  const name = fieldOf(material, "Name");
  const kind = fieldOf(material, "Type");
  if (typeof name !== "string" || (kind !== "Material" && kind !== "MaterialType")) {
    throw new Error(`the body "${geometry}" of the game names no material.`);
  }
  return { name, kind };
}

function skeletonOf(source: GameFileSource, game: GameActor): BfresSkeleton | undefined {
  const model = requireComponent(game, "Model").root.entries.get("ModelArcName");
  const path = typeof model === "string" ? `Model/${model}.${model}.bfres.zs` : "";
  return source.has(path) ? readBfres(source.readFile(path)).models[0]?.skeleton : undefined;
}
