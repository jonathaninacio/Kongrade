/** The operations that every load test uses: a platform of voxels, and a copy of an object of the game. */

import type { WrittenAddVoxelPiece, WrittenCopyObject, WrittenOperation } from "../../core/bnzon/writtenOperations.ts";
import type { WrittenPoint } from "../../core/bnzon/writtenValues.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";

type Cylinder = NonNullable<WrittenAddVoxelPiece["shapes"]>[number];

/** In metres. */
export const PLATFORM_HEIGHT = 5;

/** A cylinder of rock, that stands on the place of its piece or beside it. */
export function rockCylinder(radius: number, height: number, [centerX, centerZ]: readonly [number, number] = [0, 0]): Cylinder {
  return { shape: "cylinder", centerX, centerZ, baseY: 0, height, radius, material: "Rock_Type_00" };
}

export function rockPiece(map: string, name: string, idSeed: string, position: WrittenPoint, shapes: readonly Cylinder[]): WrittenAddVoxelPiece {
  return {
    operation: "addVoxelPiece",
    comment: `Load test: ${idSeed}`,
    map,
    name,
    partsType: "MapObjDefault80cm",
    position,
    rotationY: 0,
    idSeed,
    shapes,
  };
}

/** An object of a map of the game, and the scenario where it is read. */
export interface GameObject {
  readonly map: string;
  readonly scenario: number;
  readonly object: SceneObject;
}

export function copyTo(map: string, { map: fromMap, scenario, object }: GameObject, idSeed: string, moveTo: WrittenPoint): WrittenCopyObject {
  return {
    operation: "copyObject",
    fromMap,
    fromScenario: scenario,
    fromList: object.list,
    objectId: object.id,
    toMap: map,
    toList: object.list,
    idSeed,
    moveTo,
  };
}

/** The files that the map loads for the objects of other maps. */
export function preload(map: string, entries: readonly string[]): WrittenOperation[] {
  return entries.length === 0 ? [] : [{ operation: "addPreloadEntries", map, entries }];
}
