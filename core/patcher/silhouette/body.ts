/**
 * Makes the body of a silhouette: an actor made of voxels, which break and come back.
 */

import { fieldOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { booleanValue, hashValue } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { type ActorPackFiles, componentMember, makeActorPack, memberLike } from "../actors/actorPack.ts";
import { type ComponentSetting, type GameActor, openGameActor, requireComponent } from "../actors/gameActor.ts";
import { onePartMember } from "./carrier.ts";
import { holdField, type SilhouetteRequest, VOXEL_PARTS } from "./silhouetteTypes.ts";
import { bodyOf } from "./voxelNpc.ts";

/** The actor of the game that a body is made from: a part of a rocket, whose voxels come back. */
const FREE_BODY_MODEL = "RisingRocket_2DRegenerateParts00";
/** The one of a body that a joint holds: the club of an enemy in a film of the game, which hurts nobody. */
const HELD_BODY_MODEL = "DemoActorZainWeapon";
/** The class of a voxel part that a character holds. */
export const HELD_BODY_CLASS = "VoxelPartsModel";
/** The joint of the invisible model that holds the voxels. */
const ROOT_JOINT = "Root";

/** The settings that make a body look like the ones of the voxel characters. */
const LOOK_FIELDS = ["DisplayType", "MaterialResource", "MaterialResourceCopyType", "ModelClusterSettings", "ModelDrawOrder", "Type"];

/** The one voxel part of an actor of the game, with its name in the settings. */
interface VoxelPart {
  readonly setting: ComponentSetting;
  readonly name: string;
  readonly fields: BymlHash;
}

function voxelPartOf(game: GameActor): VoxelPart {
  const setting = requireComponent(game, VOXEL_PARTS);
  const map = setting.root.entries.get("VoxelPartsMap");
  const [part, ...others] = isBymlHash(map) ? [...map.entries] : [];
  if (part === undefined || !isBymlHash(part[1]) || others.length > 0) {
    throw new Error(`the actor "${game.name}" of the game has not one voxel part.`);
  }
  return { setting, name: part[0], fields: part[1] };
}

/** The fields that give the shape of the author to a voxel part. */
function shapeFields(geometry: string): (readonly [string, BymlValue])[] {
  return [["Geometry", `Work/Voxel/Geometry/${geometry}.al__gen__VoxelGeometry.gyml`], ["Label", "Silhouette"]];
}

function without(object: BymlHash, field: string): BymlHash {
  return hashValue([...object.entries].filter(([name]) => name !== field));
}

/**
 * The body that follows the place of the character. `eyes` are the eyes that it holds, if it does.
 *
 * It is drawn as the voxels of the maps, without a material model. With the material model of the characters, it showed
 * plain crystal, without its colours.
 */
export function freeBodyPack(source: GameFileSource, actorName: string, { geometry, bodyLook }: SilhouetteRequest, eyes: BymlHash | null): ActorPackFiles {
  const model = openGameActor(source, FREE_BODY_MODEL);
  const { setting, name, fields } = voxelPartOf(model);
  const look = bodyLook === "rocket" ? fields : without(fields, "MaterialResource");
  const root = withFields(setting.root, [["VoxelPartsMap", hashValue([[name, withFields(look, shapeFields(geometry))]])]]);
  const members = [
    memberLike(VOXEL_PARTS, componentMember(VOXEL_PARTS, actorName, "VoxelPartsParam"), root, setting, model.packPath),
    // The place of the body is the one of the eyes.
    ...(eyes === null ? [] : [onePartMember(source, actorName, withFields(eyes, [holdField({ at: [0, 0, 0] })]))]),
  ];
  // The new actor does not use the voxel settings of the rocket.
  const files = new Map([...model.files].filter(([member]) => !member.startsWith(`Component/${VOXEL_PARTS}/`)));
  return makeActorPack(source, { ...model, files }, actorName, { members });
}

/** The body that a joint of the character holds. It has the model and the look of the character. */
export function heldBodyPack(source: GameFileSource, game: GameActor, actorName: string, geometry: string): ActorPackFiles {
  const club = openGameActor(source, HELD_BODY_MODEL);
  const { setting, name, fields } = voxelPartOf(club);
  const body = bodyOf(game);
  const look = LOOK_FIELDS.flatMap((field): (readonly [string, BymlValue])[] => {
    const value = fieldOf(body, field);
    return value === undefined ? [] : [[field, value]];
  });
  // The club has the material that its place in the map gives. The body has the one of the character.
  const part = withFields(without(fields, "MaterialParameterName"), [
    ...look,
    ["IsOverwriteMaterialByPlacement", booleanValue(false)],
    holdField({ joint: ROOT_JOINT }),
    ...shapeFields(geometry),
    // With these two, the voxels come back. The ones of the club never do.
    ["IsRegisterRestoreData", booleanValue(true)],
    ["IsRegisterVoxelResultReceiver", booleanValue(true)],
  ]);
  const members = [
    memberLike(
      VOXEL_PARTS,
      componentMember(VOXEL_PARTS, actorName, "VoxelPartsParam"),
      hashValue([["VoxelPartsMap", hashValue([[name, part]])]]),
      setting,
      club.packPath,
    ),
    memberLike(
      "Model",
      componentMember("Model", actorName, "ModelParam"),
      requireComponent(game, "Model").root,
      requireComponent(club, "Model"),
      club.packPath,
    ),
    memberLike(
      "PhysicsParam",
      `PhysicsParam/${actorName}.al__PhysicsParam.bgyml`,
      hashValue([["IsUseCollider", booleanValue(true)]]),
      requireComponent(club, "PhysicsParam"),
      club.packPath,
    ),
  ];
  return makeActorPack(source, club, actorName, { members });
}
