/**
 * Copies the cameras of the copied objects, with the changes that the patch asks for.
 */

import { vectorOf } from "../../formats/byml/bymlNumbers.ts";
import { type BymlHash, isBymlHash } from "../../formats/byml/bymlTypes.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import { type CameraOwner, copyCameraTickets } from "../../patcher/cameras/cameraTickets.ts";
import { fixedCameraChanges } from "../../patcher/cameras/sceneCamera.ts";
import type { CopyObjectOperation, FieldChange } from "../bnzonTypes.ts";
import { fieldPathOf, getAtPath } from "../fieldPath.ts";
import { objectIdOf } from "./bymlFields.ts";
import type { CopiedObject } from "./copiedObject.ts";
import type { PatchRun } from "./patchRun.ts";

/** Gives the number of the cameras that it copied. */
export function copyCameras(run: PatchRun, operation: CopyObjectOperation, original: BymlHash, copied: readonly CopiedObject[]): number {
  const changes = cameraChanges(operation, original);
  const owners = cameraOwners(operation, original);
  const cameras = copied.map(({ originalId, newId, original: before, copy }) => ({
    originalId,
    newId,
    offset: moveBetween(before, copy),
    changes: changes.get(originalId),
    takenFrom: owners.get(originalId),
  }));
  return copyCameraTickets(run.dataFiles, operation.fromMap, operation.toMap, cameras);
}

/** How far a copied object is from the original. */
function moveBetween(original: BymlHash, copy: BymlHash): Vector3 {
  const from = vectorOf(original.entries.get("Translate"));
  const to = vectorOf(copy.entries.get("Translate"));
  return from === undefined || to === undefined ? [0, 0, 0] : mapVector(to, (value, axis) => value - from[axis]);
}

/** The changes to the camera of each object, by the identifier that the object has in the game. */
function cameraChanges({ cameraSet = new Map(), camera, objectId }: CopyObjectOperation, original: BymlHash): Map<string, readonly FieldChange[]> {
  const changes = new Map<string, readonly FieldChange[]>();
  for (const [path, change] of cameraSet) {
    changes.set(linkedIdAt(original, path, "cameraSet", objectId), change);
  }
  const zoneId = objectIdOf(original);
  if (camera !== undefined && zoneId !== undefined) {
    changes.set(zoneId, [...(changes.get(zoneId) ?? []), ...fixedCameraChanges(camera)]);
  }
  return changes;
}

/** The objects of the game whose cameras replace the ones of the copied objects. */
function cameraOwners({ cameraFrom = new Map(), objectId }: CopyObjectOperation, original: BymlHash): Map<string, CameraOwner> {
  return new Map([...cameraFrom].map(([path, owner]) => [linkedIdAt(original, path, "cameraFrom", objectId), owner]));
}

/**
 * The identifier of the object that a link path of the patch leads to. `field` is the field of the patch that names it.
 */
function linkedIdAt(original: BymlHash, path: string, field: string, objectId: string): string {
  const linked = getAtPath(original, fieldPathOf(path));
  const id = isBymlHash(linked) ? objectIdOf(linked) : undefined;
  if (id === undefined) {
    throw new Error(`"${field}" names "${path}", but ${objectId} has no linked object there.`);
  }
  return id;
}
