/**
 * The camera of a scene: what the game shows after a character has talked, or while DK is in a camera zone.
 *
 * It is a fixed camera. Its ticket is a copy of one of the game, with another place.
 */

import type { FieldChange, FieldPath } from "../../bnzon/bnzonTypes.ts";
import type { SceneCamera } from "../../bnzon/characterTypes.ts";
import { getAtPath, setAtPath } from "../../bnzon/fieldPath.ts";
import { fieldOf, withFields } from "../../formats/byml/bymlEdits.ts";
import { float32Of, float32Value } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { DataFileStore } from "../dataFiles.ts";
import { cameraFileOf, type CameraOwner, readCameraFile, ticketObjectId, ticketOf, writeTickets } from "./cameraTickets.ts";

/** The character of the game whose cameras are copied: it shows something while it talks. */
const CAMERA_MODEL: CameraOwner = { map: "DesertLevelStage", objectId: "587ad043-ba92-4449-bddb-9e7ee87abb61" };
/** The names of its two cameras: the one of what it shows, and the one of its conversation. */
const SCENE_CAMERA = "Look2";
const TALK_CAMERA = "TalkDefault";

/** The name of a camera. An object can have several cameras. */
function cameraNameOf(ticket: BymlValue): BymlValue | undefined {
  return fieldOf(fieldOf(ticket, "Id"), "Suffix");
}

/** The changes that make a fixed camera show `camera`. */
export function fixedCameraChanges(camera: SceneCamera): FieldChange[] {
  const poser = ["Param", "Poser"];
  const lookAt = [...poser, "LookAtPos", "CameraParameterValue", "Value"];
  const values: readonly (readonly [FieldPath, number])[] = [
    [[...poser, "AngleH", "CameraParameterValue", "Value"], camera.angleH],
    [[...poser, "AngleV"], camera.angleV],
    [[...poser, "Distance"], camera.distance],
    [[...lookAt, "X"], camera.lookAt[0]],
    [[...lookAt, "Y"], camera.lookAt[1]],
    [[...lookAt, "Z"], camera.lookAt[2]],
  ];
  return values.map(([field, value]) => ({ field, value: float32Value(value) }));
}

/** Gives a character of the mod the camera of its scene, and an ordinary camera for its conversation. */
export function addSceneCameraTicket(store: DataFileStore, map: string, objectId: string, camera: SceneCamera): void {
  const file = readCameraFile(store, map);
  if (file === null) {
    throw new Error(`map "${map}" has no camera file "${cameraFileOf(map)}" for a character's scene.`);
  }
  const talkTicket = ticketOf(withoutPlace(modelTicket(store, TALK_CAMERA)), objectId);
  const sceneTicket = withFixedCamera(ticketOf(modelTicket(store, SCENE_CAMERA), objectId), camera);
  // The character can have these two cameras already. The new ones replace them.
  const isReplaced = (ticket: BymlValue): boolean =>
    ticketObjectId(ticket) === objectId && [SCENE_CAMERA, TALK_CAMERA].some((name) => cameraNameOf(ticket) === name);
  writeTickets(store, file, [...file.tickets.filter((ticket) => !isReplaced(ticket)), talkTicket, sceneTicket]);
}

function modelTicket(store: DataFileStore, name: string): BymlHash {
  const { map, objectId } = CAMERA_MODEL;
  const tickets = readCameraFile(store, map)?.tickets ?? [];
  const found = tickets.find((ticket) => ticketObjectId(ticket) === objectId && cameraNameOf(ticket) === name);
  if (!isBymlHash(found)) {
    throw new Error(`the camera file "${cameraFileOf(map)}" has no camera "${name}" for "${objectId}", which a scene's cameras are made from.`);
  }
  return found;
}

/** Takes out the place of a camera. The game then finds a good one, as it does for most of its characters. */
function withoutPlace(ticket: BymlHash): BymlHash {
  const settings = ticket.entries.get("Param");
  if (!isBymlHash(settings)) {
    return ticket;
  }
  const kept = [...settings.entries].filter(([name]) => name !== "Poser");
  return withFields(ticket, [["Param", { kind: "hash", entries: new Map(kept) }]]);
}

function withFixedCamera(ticket: BymlHash, camera: SceneCamera): BymlValue {
  return fixedCameraChanges(camera).reduce<BymlValue>((made, { field, value }) => {
    if (float32Of(getAtPath(ticket, field)) === undefined) {
      throw new Error(`the camera a scene's is made from has no 32-bit float "${field.join(".")}".`);
    }
    return setAtPath(made, field, value);
  }, ticket);
}
