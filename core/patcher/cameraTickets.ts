/**
 * Camera settings of copied objects.
 *
 * Each map has a camera file, "Stage/Component/Camera/<map>.CameraParam.byml". Its list "Tickets" holds the camera
 * settings of the map's objects, each keyed by the object's identifier (Id.ObjId). An object copied without its
 * tickets stops the game when the game needs its camera (found while modding: a copied barrel cannon crashed the map).
 *
 * A copied ticket gets the identifier of the copy. Its values of type "MultVec" are world positions: they move by the
 * same offset as their object.
 */

import { BymlTypeCode, isBymlArray, isBymlHash, type BymlHash, type BymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../voxel/voxelGrid.ts";
import type { DataFileStore } from "./dataFiles.ts";
import { getAtPath, setAtPath } from "../bnzon/fieldPath.ts";
import type { FieldChange, FieldPath, SceneCamera } from "../bnzon/bnzonTypes.ts";

export function cameraFileOf(stageName: string): string {
  return `Stage/Component/Camera/${stageName}.CameraParam.byml`;
}

/** One copied object: its identifier in the source map, its new identifier, and how far it moved. */
export interface CopiedObjectCamera {
  readonly originalId: string;
  readonly newId: string;
  readonly offset: Vector3;
}

function readFloat32(value: BymlValue | undefined): number | undefined {
  if (value === undefined || typeof value === "string" || value.kind !== "scalar" || value.typeCode !== BymlTypeCode.float32) {
    return undefined;
  }
  return new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true);
}

function float32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

function ticketObjectId(ticket: BymlValue): string | undefined {
  if (!isBymlHash(ticket)) {
    return undefined;
  }
  const id = ticket.entries.get("Id");
  const objectId = isBymlHash(id) ? id.entries.get("ObjId") : undefined;
  return typeof objectId === "string" ? objectId : undefined;
}

/** Moves every "MultVec" value of a ticket by `offset`. */
function moveTicket(value: BymlValue, offset: Vector3): BymlValue {
  if (typeof value === "string" || value.kind === "scalar" || value.kind === "binary") {
    return value;
  }
  if (value.kind === "array") {
    return { kind: "array", items: value.items.map((item) => moveTicket(item, offset)) };
  }
  const entries = new Map<string, BymlValue>();
  for (const [name, item] of value.entries) {
    entries.set(name, moveTicket(item, offset));
  }
  const position = entries.get("Value");
  if (value.entries.get("Type") === "MultVec" && isBymlHash(position)) {
    const moved = new Map(position.entries);
    const axes = [
      ["X", offset[0]],
      ["Y", offset[1]],
      ["Z", offset[2]],
    ] as const;
    for (const [axis, delta] of axes) {
      const coordinate = readFloat32(position.entries.get(axis));
      if (coordinate === undefined) {
        throw new Error(`a camera position (MultVec) has no 32-bit float "${axis}".`);
      }
      moved.set(axis, float32(coordinate + delta));
    }
    entries.set("Value", { kind: "hash", entries: moved });
  }
  return { kind: "hash", entries };
}

function ticketsOf(root: BymlValue, file: string): readonly BymlValue[] {
  const tickets = isBymlHash(root) ? root.entries.get("Tickets") : undefined;
  if (!isBymlArray(tickets)) {
    throw new Error(`the camera file "${file}" has no list "Tickets".`);
  }
  return tickets.items;
}

/**
 * The fixed camera whose settings a scene's camera takes, all but its place: the second camera ("Look2") of an NPC of
 * the desert that shows something while it talks (its dialogue: SimpleLookCamera2Talk_Balloon).
 */
export const SCENE_CAMERA_MODEL = { map: "DesertLevelStage", objectId: "587ad043-ba92-4449-bddb-9e7ee87abb61", suffix: "Look2" } as const;
/** The ordinary camera of a talk: every NPC of the game that talks under it, then shows a scene, has this ticket. */
const TALK_CAMERA_SUFFIX = "TalkDefault";

function ticketSuffix(ticket: BymlValue): string | undefined {
  const id = isBymlHash(ticket) ? ticket.entries.get("Id") : undefined;
  const suffix = isBymlHash(id) ? id.entries.get("Suffix") : undefined;
  return typeof suffix === "string" ? suffix : undefined;
}

/** What a fixed camera's settings become to show `camera`: its angles, its distance and the point it looks at. */
export function fixedCameraChanges(camera: SceneCamera): FieldChange[] {
  const poser = ["Param", "Poser"];
  const values: readonly (readonly [FieldPath, number])[] = [
    [[...poser, "AngleH", "CameraParameterValue", "Value"], camera.angleH],
    [[...poser, "AngleV"], camera.angleV],
    [[...poser, "Distance"], camera.distance],
    [[...poser, "LookAtPos", "CameraParameterValue", "Value", "X"], camera.lookAt[0]],
    [[...poser, "LookAtPos", "CameraParameterValue", "Value", "Y"], camera.lookAt[1]],
    [[...poser, "LookAtPos", "CameraParameterValue", "Value", "Z"], camera.lookAt[2]],
  ];
  return values.map(([field, value]) => ({ field, value: float32(value) }));
}

/** A fixed camera's ticket made to show `camera`; throws when the ticket is not a fixed camera's. */
function withFixedCamera(ticket: BymlValue, camera: SceneCamera): BymlValue {
  let made = ticket;
  for (const { field, value } of fixedCameraChanges(camera)) {
    if (readFloat32(getAtPath(ticket, field)) === undefined) {
      throw new Error(`the camera a scene's is made from has no 32-bit float "${field.join(".")}".`);
    }
    made = setAtPath(made, field, value);
  }
  return made;
}

/**
 * Gives the NPC `objectId` of `map` its scene's camera (a ticket of its own, under the suffix of the model's) and the
 * ordinary camera of its line: the model's without its own settings, as many NPCs of the game have it.
 */
export function addSceneCameraTicket(store: DataFileStore, map: string, objectId: string, camera: SceneCamera): void {
  const modelFile = cameraFileOf(SCENE_CAMERA_MODEL.map);
  const modelTicket = (suffix: string): BymlHash => {
    const found = ticketsOf(store.getDocument(modelFile, null), modelFile).find(
      (ticket) => ticketObjectId(ticket) === SCENE_CAMERA_MODEL.objectId && ticketSuffix(ticket) === suffix,
    );
    if (found === undefined || !isBymlHash(found)) {
      throw new Error(`the camera file "${modelFile}" has no camera "${suffix}" for "${SCENE_CAMERA_MODEL.objectId}", which a scene's cameras are made from.`);
    }
    return found;
  };
  const model = modelTicket(SCENE_CAMERA_MODEL.suffix);
  const talkModel = modelTicket(TALK_CAMERA_SUFFIX);
  const talkSettings = talkModel.entries.get("Param");
  const talk = setAtPath(
    isBymlHash(talkSettings)
      ? { kind: "hash", entries: new Map([...talkModel.entries, ["Param", { kind: "hash", entries: new Map([...talkSettings.entries].filter(([key]) => key !== "Poser")) }]]) }
      : talkModel,
    ["Id", "ObjId"],
    objectId,
  );
  const ticket = withFixedCamera(setAtPath(model, ["Id", "ObjId"], objectId), camera);
  const file = cameraFileOf(map);
  if (!store.has(file, null)) {
    throw new Error(`map "${map}" has no camera file "${file}" for a character's scene.`);
  }
  const target = store.getDocument(file, null);
  if (!isBymlHash(target)) {
    throw new Error(`the camera file "${file}" is not an object.`);
  }
  // The character copied may have cameras of these names already: the scene's take their place.
  const made: readonly (string | undefined)[] = [SCENE_CAMERA_MODEL.suffix, TALK_CAMERA_SUFFIX];
  const kept = ticketsOf(target, file).filter((other) => ticketObjectId(other) !== objectId || !made.includes(ticketSuffix(other)));
  store.setDocument(file, null, { kind: "hash", entries: new Map([...target.entries, ["Tickets", { kind: "array", items: [...kept, talk, ticket] }]]) });
}

/**
 * Copies the tickets of the copied objects from the source map's camera file to the target map's. Returns the number
 * of tickets copied. A map without a camera file has no tickets to copy.
 */
export function copyCameraTickets(
  store: DataFileStore,
  fromMap: string,
  toMap: string,
  copied: readonly CopiedObjectCamera[],
  changes: ReadonlyMap<string, readonly { readonly field: FieldPath; readonly value: BymlValue }[]> = new Map(),
  ticketsFrom: ReadonlyMap<string, { readonly map: string; readonly objectId: string }> = new Map(),
): number {
  const fromFile = cameraFileOf(fromMap);
  if (copied.length === 0 || !store.has(fromFile, null)) {
    if (changes.size > 0) {
      throw new Error(`"cameraSet": map "${fromMap}" has no camera file.`);
    }
    return 0;
  }
  const changed = new Set<string>();
  const sourceTickets = ticketsOf(store.getDocument(fromFile, null), fromFile);
  const added: BymlValue[] = [];
  for (const object of copied) {
    // Another object's ticket in its stead ("cameraFrom"), found in its own map's camera file.
    const from = ticketsFrom.get(object.originalId);
    const otherFile = from === undefined ? null : cameraFileOf(from.map);
    if (from !== undefined && otherFile !== null && !store.has(otherFile, null)) {
      throw new Error(`"cameraFrom": map "${from.map}" has no camera file.`);
    }
    const lookIn = from === undefined || otherFile === null ? sourceTickets : ticketsOf(store.getDocument(otherFile, null), otherFile);
    const lookFor = from?.objectId ?? object.originalId;
    if (from !== undefined && !lookIn.some((ticket) => ticketObjectId(ticket) === lookFor)) {
      throw new Error(`"cameraFrom": ${from.objectId} has no camera ticket in "${otherFile}".`);
    }
    for (const ticket of lookIn) {
      if (ticketObjectId(ticket) !== lookFor || !isBymlHash(ticket)) {
        continue;
      }
      let moved = moveTicket(ticket, object.offset);
      for (const { field, value } of changes.get(object.originalId) ?? []) {
        moved = setAtPath(moved, field, value);
        changed.add(object.originalId);
      }
      const id = ticket.entries.get("Id");
      if (!isBymlHash(moved) || !isBymlHash(id)) {
        continue;
      }
      const entries = new Map(moved.entries);
      entries.set("Id", { kind: "hash", entries: new Map([...id.entries, ["ObjId", object.newId]]) });
      added.push({ kind: "hash", entries });
    }
  }
  const missing = [...changes.keys()].find((id) => !changed.has(id) && (changes.get(id)?.length ?? 0) > 0);
  if (missing !== undefined) {
    throw new Error(`"cameraSet": ${missing} has no camera ticket in "${fromFile}".`);
  }
  if (added.length === 0) {
    return 0;
  }
  const toFile = cameraFileOf(toMap);
  if (!store.has(toFile, null)) {
    throw new Error(`the copied objects have camera settings, but map "${toMap}" has no camera file "${toFile}".`);
  }
  const target = store.getDocument(toFile, null);
  const targetTickets = ticketsOf(target, toFile);
  const existing = new Set(targetTickets.map(ticketObjectId));
  const clash = added.map(ticketObjectId).find((id) => existing.has(id));
  if (clash !== undefined) {
    throw new Error(`the camera file "${toFile}" already has tickets for "${clash}".`);
  }
  if (!isBymlHash(target)) {
    throw new Error(`the camera file "${toFile}" is not an object.`);
  }
  const updated: BymlHash = {
    kind: "hash",
    entries: new Map([...target.entries, ["Tickets", { kind: "array", items: [...targetTickets, ...added] }]]),
  };
  store.setDocument(toFile, null, updated);
  return added.length;
}
