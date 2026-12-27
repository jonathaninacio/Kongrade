/**
 * The object that places a new voxel piece in the map. It is a copy of an object of the game, with its own identifiers.
 */

import { vectorValue } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlHash, isBymlScalar } from "../../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { computeUuid5 } from "../../identity/uuid5.ts";
import type { CopyObjectOperation } from "../bnzonTypes.ts";
import { type AddVoxelPieceOperation, isTurnedSource, type ObjectModel } from "../voxelPieceTypes.ts";
import { findObject, listOf, stageMapOf } from "./mapObjects.ts";
import { renewGuidUInt64, renewIdentifiers, startRenewal } from "./newIdentifiers.ts";
import { ACTOR_NAME_FIELDS, renameActor } from "./objectLinks.ts";
import type { PatchRun } from "./patchRun.ts";

/** An object of the game that a new piece copies, and its actor. */
export interface PieceModel {
  readonly object: BymlHash;
  readonly actor: string;
}

/** The object that the patch names, or a piece of the ground of the map. */
export function pieceModelOf(run: PatchRun, { map, baseActor, objectModel }: AddVoxelPieceOperation): PieceModel {
  const object = objectModel === null ? findGroundPiece(run, map, baseActor) : findVoxelObject(run, objectModel);
  const actor = object.entries.get("UnitConfigName");
  if (typeof actor !== "string") {
    throw new Error("internal error: the model of the piece has no UnitConfigName.");
  }
  return { object, actor };
}

/** An object of the game that is made of voxels, such as a piece that breaks. */
function findVoxelObject(run: PatchRun, { map, objectId }: ObjectModel): BymlHash {
  const object = findObject(run, map, null, "ObjectList", objectId);
  const className = object.entries.get("ParameterClassName");
  const classText = typeof className === "string" ? className : "?";
  if (!classText.startsWith("Voxel")) {
    throw new Error(
      `the object "${objectId}" of map "${map}" is not made of voxels (its class is "${classText}"); it cannot be the model of a piece.`,
    );
  }
  return object;
}

/** The first piece of the ground of a map that has an actor of its own. `actor` names the one to find. */
function findGroundPiece(run: PatchRun, map: string, actor: string | null): BymlHash {
  const pieces = stageMapOf(run, map).scenarios.flatMap((scenario) => listOf(scenario, "VoxelObjList")?.items ?? []);
  const found = pieces.find((piece) => isBymlHash(piece) && hasOwnActor(piece) && (actor === null || piece.entries.get("UnitConfigName") === actor));
  if (!isBymlHash(found)) {
    throw new Error(`map "${map}" has no terrain piece with an actor${actor === null ? "" : ` named "${actor}"`} to copy.`);
  }
  return found;
}

function hasOwnActor({ entries }: BymlHash): boolean {
  const createsActor = entries.get("IsCreateActor");
  return entries.get("ParameterClassName") === "VoxelFixMapParts" && isBymlScalar(createsActor) && createsActor.bytes.some((byte) => byte !== 0);
}

/** Makes the object of the new piece. `actorName` is its own actor. */
export function makePieceObject(run: PatchRun, model: PieceModel, operation: AddVoxelPieceOperation, position: Vector3, actorName: string): BymlHash {
  const entries = new Map(model.object.entries);
  const displayName = `MOD：${operation.name}`;
  setOwnIdentifiers(run, entries, operation.idSeed);
  entries.set("Links", keptLinks(run, model, operation, actorName));
  entries.set("comment", operation.comment ?? `MOD: voxel piece ${operation.name}`);
  for (const field of ACTOR_NAME_FIELDS) {
    entries.set(field, actorName);
  }
  if (typeof entries.get("PlacementFileName") === "string") {
    entries.set("PlacementFileName", operation.map);
  }
  entries.set("DisplayName", displayName);
  const unitConfig = entries.get("UnitConfig");
  if (isBymlHash(unitConfig)) {
    entries.set("UnitConfig", { kind: "hash", entries: new Map([...unitConfig.entries, ["DisplayName", displayName]]) });
  }
  const { rotation, scale } = isTurnedSource(operation.source) ? operation.source : { rotation: [0, operation.rotationY, 0], scale: [1, 1, 1] } as const;
  entries.set("Translate", vectorValue(position));
  entries.set("Rotate", vectorValue(rotation));
  entries.set("Scale", vectorValue(scale));
  return { kind: "hash", entries };
}

function setOwnIdentifiers(run: PatchRun, entries: Map<string, BymlValue>, idSeed: string): void {
  const guid = computeUuid5(run.idNamespace, `${idSeed}/guid`);
  entries.set("Id", computeUuid5(run.idNamespace, `${idSeed}/id`));
  entries.set("Guid", guid);
  entries.set("PreviousIds", { kind: "array", items: [guid] });
  renewGuidUInt64(entries, run.idNamespace, idSeed);
}

/**
 * The links of the model that the new piece keeps. The linked objects are copied, with their own identifiers.
 *
 * The next stop of a piece that moves is linked, and it has the actor of the piece too. So its copy gets the new actor.
 */
function keptLinks(run: PatchRun, model: PieceModel, operation: AddVoxelPieceOperation, actorName: string): BymlValue {
  const { objectModel, map, scenarios, idSeed } = operation;
  if (objectModel === null || objectModel.keepLinks.length === 0) {
    return { kind: "hash", entries: new Map() };
  }
  const modelLinks = model.object.entries.get("Links");
  const kept = objectModel.keepLinks.map((name) => {
    const targets = isBymlHash(modelLinks) ? modelLinks.entries.get(name) : undefined;
    if (targets === undefined) {
      throw new Error(`the model "${objectModel.objectId}" has no link "${name}" to keep.`);
    }
    return [name, targets] as const;
  });
  const asCopy: CopyObjectOperation = {
    operation: "copyObject",
    fromMap: objectModel.map,
    fromScenario: null,
    fromList: "ObjectList",
    objectId: objectModel.objectId,
    toMap: map,
    scenarios,
    toList: "ObjectList",
    idSeed,
    remove: [],
    linkIdSeeds: new Map(),
    moveTo: null,
    set: [],
  };
  const holder: BymlHash = { kind: "hash", entries: new Map([["Links", { kind: "hash", entries: new Map(kept) }]]) };
  const copy = renameActor(renewIdentifiers(run, holder, asCopy, startRenewal()), model.actor, actorName);
  const links = copy.entries.get("Links");
  if (links === undefined) {
    throw new Error("internal error: the kept links were lost.");
  }
  return links;
}
