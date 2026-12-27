/**
 * The cameras of the objects of a map.
 *
 * Each map has a camera file. It lists tickets, and a ticket has the settings of one camera of one object. ⚠️ When the
 * game must show an object that has lost its ticket, the game stops. So a copied object needs a copy of its tickets.
 */

import type { FieldChange } from "../../bnzon/bnzonTypes.ts";
import { setAtPath } from "../../bnzon/fieldPath.ts";
import { fieldOf, listValue, withFields } from "../../formats/byml/bymlEdits.ts";
import { float32Of, float32Value } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, type BymlValue, isBymlArray, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import type { DataFileStore } from "../dataFiles.ts";

/** An object of the game that has a camera. */
export interface CameraOwner {
  readonly map: string;
  readonly objectId: string;
}

/** A copied object, whose cameras must be copied too. */
export interface CopiedObjectCamera {
  readonly originalId: string;
  readonly newId: string;
  /** How far the copy is from the original. */
  readonly offset: Vector3;
  /** The changes to the settings of its cameras. */
  readonly changes?: readonly FieldChange[] | undefined;
  /** Another object, whose cameras the copy takes instead of the ones of the original. */
  readonly takenFrom?: CameraOwner | undefined;
}

export function cameraFileOf(stageName: string): string {
  return `Stage/Component/Camera/${stageName}.CameraParam.byml`;
}

/** The tickets of a camera file, and the file itself. */
export interface CameraFile {
  readonly path: string;
  readonly root: BymlHash;
  readonly tickets: readonly BymlValue[];
}

/** Null when the map has no camera file. */
export function readCameraFile(store: DataFileStore, map: string): CameraFile | null {
  const path = cameraFileOf(map);
  if (!store.has(path, null)) {
    return null;
  }
  const root = store.getDocument(path, null);
  const tickets = fieldOf(root, "Tickets");
  if (!isBymlHash(root) || !isBymlArray(tickets)) {
    throw new Error(`the camera file "${path}" has no list "Tickets".`);
  }
  return { path, root, tickets: tickets.items };
}

export function writeTickets(store: DataFileStore, { path, root }: CameraFile, tickets: readonly BymlValue[]): void {
  store.setDocument(path, null, withFields(root, [["Tickets", listValue(tickets)]]));
}

/** The identifier of the object that a ticket is for. */
export function ticketObjectId(ticket: BymlValue): string | undefined {
  const id = fieldOf(fieldOf(ticket, "Id"), "ObjId");
  return typeof id === "string" ? id : undefined;
}

/**
 * Copies the tickets of the copied objects, from the camera file of a map to the one of another map. Gives the number
 * of the tickets that it copied.
 */
export function copyCameraTickets(store: DataFileStore, fromMap: string, toMap: string, copied: readonly CopiedObjectCamera[]): number {
  const from = copied.length === 0 ? null : readCameraFile(store, fromMap);
  if (from === null) {
    if (copied.some(hasChanges)) {
      throw new Error(`"cameraSet": map "${fromMap}" has no camera file.`);
    }
    return 0;
  }
  const added = copied.flatMap((object) => copiedTickets(store, from, object));
  if (added.length > 0) {
    addTickets(store, toMap, added);
  }
  return added.length;
}

function hasChanges({ changes = [] }: CopiedObjectCamera): boolean {
  return changes.length > 0;
}

function copiedTickets(store: DataFileStore, from: CameraFile, object: CopiedObjectCamera): BymlHash[] {
  const { takenFrom, offset, newId, originalId, changes = [] } = object;
  const tickets = takenFrom === undefined ? ticketsFor(from, originalId) : ticketsOfOwner(store, takenFrom);
  if (tickets.length === 0 && hasChanges(object)) {
    throw new Error(`"cameraSet": ${originalId} has no camera ticket in "${from.path}".`);
  }
  return tickets.map((ticket) => {
    const changed = changes.reduce((made, { field, value }) => setAtPath(made, field, value), moveTicket(ticket, offset));
    return ticketOf(changed, newId);
  });
}

function ticketsFor({ tickets }: CameraFile, objectId: string): readonly BymlValue[] {
  return tickets.filter((ticket) => ticketObjectId(ticket) === objectId);
}

function ticketsOfOwner(store: DataFileStore, { map, objectId }: CameraOwner): readonly BymlValue[] {
  const file = readCameraFile(store, map);
  if (file === null) {
    throw new Error(`"cameraFrom": map "${map}" has no camera file.`);
  }
  const tickets = ticketsFor(file, objectId);
  if (tickets.length === 0) {
    throw new Error(`"cameraFrom": ${objectId} has no camera ticket in "${file.path}".`);
  }
  return tickets;
}

/** The same ticket for another object. */
export function ticketOf(ticket: BymlValue, objectId: string): BymlHash {
  const changed = setAtPath(ticket, ["Id", "ObjId"], objectId);
  if (!isBymlHash(changed)) {
    throw new Error("internal error: a camera ticket is not an object.");
  }
  return changed;
}

function addTickets(store: DataFileStore, map: string, added: readonly BymlHash[]): void {
  const file = readCameraFile(store, map);
  if (file === null) {
    throw new Error(`the copied objects have camera settings, but map "${map}" has no camera file "${cameraFileOf(map)}".`);
  }
  const existing = new Set(file.tickets.map(ticketObjectId));
  const clash = added.map(ticketObjectId).find((id) => existing.has(id));
  if (clash !== undefined) {
    throw new Error(`the camera file "${file.path}" already has tickets for "${clash}".`);
  }
  writeTickets(store, file, [...file.tickets, ...added]);
}

/** Moves each place that a ticket has. The type of such a value is "MultVec". */
function moveTicket(value: BymlValue, offset: Vector3): BymlValue {
  if (isBymlArray(value)) {
    return listValue(value.items.map((item) => moveTicket(item, offset)));
  }
  if (!isBymlHash(value)) {
    return value;
  }
  const moved = withFields(value, [...value.entries].map(([name, item]) => [name, moveTicket(item, offset)] as const));
  const place = moved.entries.get("Value");
  return value.entries.get("Type") === "MultVec" && isBymlHash(place) ? withFields(moved, [["Value", movedPlace(place, offset)]]) : moved;
}

function movedPlace(place: BymlHash, offset: Vector3): BymlHash {
  const coordinates = ["X", "Y", "Z"].map((axis, index): readonly [string, BymlValue] => {
    const coordinate = float32Of(place.entries.get(axis));
    if (coordinate === undefined) {
      throw new Error(`a camera position (MultVec) has no 32-bit float "${axis}".`);
    }
    return [axis, float32Value(coordinate + (offset[index] ?? 0))];
  });
  return withFields(place, coordinates);
}
