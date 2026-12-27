/**
 * Finds the objects of a map that the game does not read.
 *
 * In most maps, the game makes the ground when the map loads, from the voxel pieces and the shapes of the map. In some
 * maps, the ground is already made, in files.
 * The map still has the pieces and the shapes that were used to make it, and the game does not read them again. If the
 * window drew them, they would hide the real
 * ground.
 */

import { plainValue } from "../../../core/formats/plainFields.ts";
import type { GameFileSource } from "../../../core/maps/stageMapFile.ts";
import type { SceneObject } from "./mapTypes.ts";
import type { PlacedField } from "./sceneObjects.ts";

/**
 * True: all the ground of the map is already made. `scene` is the scene of the map, which gives its name to the folder
 * of the files.
 */
export function isGroundMade(source: GameFileSource, scene: string | null, fields: readonly PlacedField[]): boolean {
  return scene !== null && fields.length > 0 && fields.every(({ id }) => source.has(`Voxel/Const/${scene}/${id}/Info.bin`));
}

/** The Ids of the objects that the game does not read, in a map where the ground is already made. */
export function ignoredIdsOf(objects: readonly SceneObject[]): Set<string> {
  return new Set(objects.filter(isInMadeGround).map(({ id }) => id));
}

function isInMadeGround({ list, className, pieceGeometry, materialChange, fields }: SceneObject): boolean {
  if (list !== "VoxelObjList") {
    return false;
  }
  if (className === "VoxelFixMapParts") {
    // This field is true for the pieces that the game still makes one by one, such as the ones that move.
    return plainValue(fields["IsCreateActor"]) !== true;
  }
  // The ground already has the materials that these objects changed. A shape is in the ground too. For the areas that
  // make the ground wet, it is not known.
  return materialChange !== null || (pieceGeometry === null && !className.includes("WetArea"));
}
