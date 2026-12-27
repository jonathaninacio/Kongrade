/**
 * A copy of an object of the game, written as an operation.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import type { CopyDestination, WrittenCopyObject } from "./writtenOperations.ts";
import type { WrittenFields, WrittenPoint } from "./writtenValues.ts";

/** An object of the game that Kongrade copies: its map, its list there, and its Id. */
export interface GameObject {
  readonly map: string;
  readonly list: string;
  readonly id: string;
  /** The scenario where it is. Absent: it is in all the scenarios of its map. */
  readonly scenario?: number;
  /** Its links that a copy must not have: they lead to other objects of its map. */
  readonly remove?: readonly string[];
}

/** A new object in `destination`: a copy of `original`, moved to `moveTo`, with the fields of `set` changed. */
export function copyOfGameObject(
  original: GameObject,
  destination: CopyDestination,
  idSeed: string,
  moveTo: WrittenPoint,
  set: WrittenFields,
): WrittenCopyObject {
  return {
    operation: "copyObject",
    fromMap: original.map,
    fromScenario: original.scenario,
    fromList: original.list,
    objectId: original.id,
    ...destination,
    toList: original.list,
    idSeed,
    remove: original.remove,
    moveTo,
    set,
  };
}
