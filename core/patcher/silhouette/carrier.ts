/**
 * Makes the invisible actors that carry the body of a silhouette: the carrier, which is the character without its body,
 * and the anchor.
 */

import { itemsOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { booleanValue, float32Value, hashValue } from "../../formats/byml/bymlNumbers.ts";
import type { BymlHash, BymlValue } from "../../formats/byml/bymlTypes.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";
import { type ActorMember, type ActorPackFiles, componentMember, makeActorPack, memberLike } from "../actors/actorPack.ts";
import { type GameActor, openGameActor, requireComponent } from "../actors/gameActor.ts";
import { faceParts } from "./face.ts";
import { CREATOR_LIST, type FaceNames, type Hold, holdField, madePart, type SilhouetteRequest, SUB_ACTOR } from "./silhouetteTypes.ts";

/**
 * What the carrier bumps into things with: a sphere of 25 cm at its feet, made for an insect of the game. The usual one
 * of the characters is 3 m high, and would push the body away.
 */
const SMALL_COLLISION = "Work/Phive/ControllerSetParam/SmallBug.phive__ControllerSetParam.gyml";
/** How far the movements take the body from its place, in metres. The highest jump is 2.2 m. */
const MOVEMENT_REACH = 3;
/**
 * The room that each part of a list takes in the memory. This rule was found by comparing all the lists of the game.
 */
const ROOM_PER_PART = 224;
/** The actor of the game that the anchor is made from: the legs of the voxel characters, which a joint can hold. */
const ANCHOR_MODEL = "VoxelNPCLegCenter";
/** An actor of the game that makes one part. Its settings need the same room as the ones of the mod. */
const ONE_PART_MODEL = "RisingRocket_2DFloaterModel00";

/** The setting of the parts of an actor, with a list of one part. */
export function onePartMember(source: GameFileSource, actorName: string, part: BymlHash): ActorMember {
  const model = openGameActor(source, ONE_PART_MODEL);
  const root = hashValue([[CREATOR_LIST, listValue([part])]]);
  return memberLike(SUB_ACTOR, componentMember(SUB_ACTOR, actorName, "SubActorParam"), root, requireComponent(model, SUB_ACTOR), model.packPath);
}

/** What the carrier holds besides its eyes and its legs: the anchor, or the body itself. */
export interface HeldPart {
  readonly name: string;
  readonly className: string;
  readonly hold: Hold;
  /** Where this part is, from the feet of the character. */
  readonly place: Vector3;
}

export interface CarrierParts {
  readonly held: HeldPart;
  /** What holds the eyes. Null: the body holds them. */
  readonly eyesHold: Hold | null;
  readonly face: FaceNames;
}

/**
 * The files of the carrier that change: what it holds, what it bumps into things with, and from how far it is drawn.
 */
export function carrierMembers(game: GameActor, actorName: string, { held, eyesHold, face }: CarrierParts, silhouette: SilhouetteRequest): ActorMember[] {
  const made = requireComponent(game, SUB_ACTOR);
  const syncs = ["IsSyncAlphaMask", "IsSyncAppear", "IsSyncClipping", "IsSyncHide"].map((name): readonly [string, BymlValue] => [name, booleanValue(true)]);
  const parts = [...faceParts(game, face, eyesHold), madePart(held.name, held.className, [holdField(held.hold), ...syncs])];
  const added = Math.max(0, parts.length - itemsOf(made.root.entries.get(CREATOR_LIST)).length);
  const partList = withFields(made.root, [[CREATOR_LIST, listValue(parts)]]);

  const physics = requireComponent(game, "PhysicsParam");
  const collision = withFields(physics.root, [["ControllerSetPath", SMALL_COLLISION]]);

  const clipping = requireComponent(game, "Clipping");
  const clippingFields = new Map(clipping.root.entries).set("Radius", float32Value(drawnRadius(silhouette, held.place)));
  // The bodies of the game hide what is behind them. A silhouette can have holes.
  clippingFields.delete("IsForceDynamicOccluder");
  return [
    memberLike(SUB_ACTOR, componentMember(SUB_ACTOR, actorName, "SubActorParam"), partList, made, game.packPath, ROOM_PER_PART * added),
    memberLike("PhysicsParam", `PhysicsParam/${actorName}.al__PhysicsParam.bgyml`, collision, physics, game.packPath),
    memberLike("Clipping", componentMember("Clipping", actorName, "ClippingParam"), hashValue(clippingFields), clipping, game.packPath),
  ];
}

/**
 * The radius of a sphere around the character that always has its body in it. The game does not draw what is out of the
 * screen.
 */
function drawnRadius({ aabbMin, aabbMax }: SilhouetteRequest, place: Vector3): number {
  const corner = mapVector(aabbMin, (low, axis) => Math.max(Math.abs(low), Math.abs(aabbMax[axis])));
  return Math.ceil(Math.hypot(...corner) + Math.hypot(...place) + MOVEMENT_REACH);
}

/** The anchor. It has the skeleton of the character and nothing to see, and it makes the body. */
export function anchorPack(source: GameFileSource, game: GameActor, actorName: string, body: string): ActorPackFiles {
  const model = requireComponent(game, "Model");
  const part = madePart(body, "VoxelRegenerateObj", [
    ["IsSyncAppear", booleanValue(true)],
    ["IsSyncCalcAnim", booleanValue(false)],
    ["IsSyncClipping", booleanValue(true)],
    ["IsSyncHide", booleanValue(true)],
  ]);
  const members = [
    memberLike("Model", componentMember("Model", actorName, "ModelParam"), model.root, model, game.packPath),
    onePartMember(source, actorName, part),
  ];
  return makeActorPack(source, openGameActor(source, ANCHOR_MODEL), actorName, { members, without: ["AnimInfo"] });
}
