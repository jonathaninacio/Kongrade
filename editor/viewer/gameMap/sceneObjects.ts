/**
 * Reads the objects of a scenario of a map, as the window shows them.
 */

import { isDeepStrictEqual } from "node:util";
import { objectsOf } from "../../../core/formats/byml/bymlEdits.ts";
import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { VoxelFieldMesh } from "../../../core/voxel/ground/groundMeshTypes.ts";
import { materialChangeOf } from "../../../core/voxel/materials/materialChange.ts";
import type { ActorLooks } from "../gameModels/ActorLooks.ts";
import { gameShotOf, recycleTargetOf } from "./linkedPlaces.ts";
import { linksOf } from "./mapLinks.ts";
import type { SceneObject, SinkholeShape } from "./mapTypes.ts";
import { isTrueIn, placementOf, positionOf, targetsOf, textIn, writtenFieldsOf } from "./objectFields.ts";
import { railGraphOf } from "./railGraph.ts";

/** The lists of a scenario that have the objects of the map. */
const OBJECT_LISTS = ["ObjectList", "AreaList", "VoxelObjList", "PlayerList"] as const;

/** An object as the game writes it, and the list where it is. */
export interface PlacedObject {
  readonly id: string;
  readonly list: string;
  readonly object: BymlHash;
}

/** The objects of the map. An object without an Id is left out. */
export function placedObjectsOf(scenario: BymlHash): PlacedObject[] {
  return OBJECT_LISTS.flatMap((list) =>
    objectsOf(scenario.entries.get(list)).flatMap((object) => {
      const id = object.entries.get("Id");
      return typeof id === "string" ? [{ id, list, object }] : [];
    }),
  );
}

/**
 * What reading the objects needs. `originals` has the objects of the map without the open mod, by Id. Null: no mod is
 * open.
 */
interface ReadContext {
  readonly looks: ActorLooks;
  readonly originals: ReadonlyMap<string, BymlHash> | null;
}

export function readSceneObjects(placed: readonly PlacedObject[], context: ReadContext): SceneObject[] {
  const placedIds = new Set(placed.map(({ id }) => id));
  return placed.map((element) => readSceneObject(element, placedIds, context));
}

function readSceneObject({ id, list, object }: PlacedObject, placedIds: ReadonlySet<string>, { looks, originals }: ReadContext): SceneObject {
  const className = textIn(object, "ParameterClassName") ?? "";
  const unitName = textIn(object, "UnitConfigName") ?? "";
  const shape = looks.shapeOf({ list, className, unitName }, object);
  const original = originals?.get(id);
  const fields = writtenFieldsOf(object);
  return {
    id,
    list,
    className,
    unitName,
    label: textIn(object, "comment") ?? (className === "" ? unitName : className),
    ...placementOf(object),
    ...shape,
    addedByPatch: originals !== null && original === undefined,
    changedByPatch: original !== undefined && !isDeepStrictEqual(original, object),
    isEraser: shape.pieceGeometry !== null && isTrueIn(object, "IsEraser"),
    // These two depend on the other objects: `carving.ts` and `ignoredObjects.ts` find them.
    ignoredByGame: false,
    carvedBy: [],
    materialChange: materialChangeOf(className, fields),
    links: linksOf(object, placedIds),
    fields,
    rail: className === "Minecart" ? railGraphOf(object) : null,
    recycleTarget: className === "RecycleVoxel" ? recycleTargetOf(object) : null,
    shot: gameShotOf(object, className),
  };
}

/** The holes of the map. The hole is in a link of its peg. */
export function sinkholesOf(placed: readonly PlacedObject[]): SinkholeShape[] {
  const pegs = placed.filter(({ object }) => textIn(object, "ParameterClassName") === "SinkholeGenerator");
  return pegs.flatMap(({ id, object }) => {
    const hole = targetsOf(object, "Sinkhole")[0];
    if (hole === undefined) {
      return [];
    }
    const { position, scale } = placementOf(hole);
    return [{ pegId: id, pegPosition: positionOf(object), position, scale }];
  });
}

/** Where a field of the ground is. A field is a part of the ground of the map that is already made. */
export type PlacedField = Pick<VoxelFieldMesh, "id" | "position" | "rotation" | "size">;

export function fieldsOf(scenario: BymlHash): PlacedField[] {
  return objectsOf(scenario.entries.get("VoxelField")).flatMap((field) => {
    const id = textIn(field, "Id");
    const { position, rotation, scale } = placementOf(field);
    return id === null ? [] : [{ id, position, rotation, size: scale }];
  });
}
