/**
 * The blocks of a load test. A block stands for a sublayer that a user would make. It has a platform of voxels, and 50
 * copies of the objects that the map has the most.
 *
 * The blocks are one under the other, under the map. The game loads a whole map, so the player does not have to reach
 * them.
 */

import type { WrittenOperation } from "../../core/bnzon/writtenOperations.ts";
import { editModeOf } from "../../editor/viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";
import { copyTo, type GameObject, PLATFORM_HEIGHT, rockCylinder, rockPiece } from "./testOperations.ts";

/** What a block copies: how many objects of each class. */
const OBJECTS_OF_BLOCK = [
  ["BreakMapParts", 18],
  ["BlowBreakMapParts", 8],
  ["CoverMapParts", 6],
  ["FixMapParts", 6],
  ["VoxelBreakFragmentMapParts", 6],
  ["DecorationDecalMapParts", 2],
  ["ThrowableItemBox", 2],
  ["Lizard", 1],
  ["Npc2VoxelTalkerDefault", 1],
] as const;
/** In metres. */
const FIRST_HEIGHT = -700;
const BLOCK_SPACING = 250;
const PLATFORM_RADIUS = 30;

/** The objects that a block copies. */
export function objectsOfBlock(objects: readonly SceneObject[]): SceneObject[] {
  return OBJECTS_OF_BLOCK.flatMap(([className, count]) => {
    const picked = mostVaried(objects.filter((object) => isUsable(object) && object.className === className)).slice(0, count);
    if (picked.length < count) {
      throw new Error(`The map has only ${picked.length} usable "${className}". A block needs ${count}.`);
    }
    return picked;
  });
}

function isUsable(object: SceneObject): boolean {
  return object.list === "ObjectList" && editModeOf(object) !== "source";
}

/**
 * The objects in the order in which they are taken: first one of each actor, then the others. The ones with the fewest
 * links come first, because a link ties a copy to the switches of the map.
 */
function mostVaried(objects: readonly SceneObject[]): SceneObject[] {
  const sorted = objects.toSorted((a, b) => a.links.length - b.links.length);
  const firstOfActor = new Set(new Map(sorted.toReversed().map((object) => [object.unitName, object])).values());
  return [...sorted.filter((object) => firstOfActor.has(object)), ...sorted.filter((object) => !firstOfActor.has(object))];
}

/** The operations of one block. `number` starts at 1. */
export function blockOperations(map: string, number: number, objects: readonly GameObject[]): WrittenOperation[] {
  const height = FIRST_HEIGHT - (number - 1) * BLOCK_SPACING;
  const name = `BnzLoadPlatform${String(number).padStart(2, "0")}`;
  const platform = rockPiece(map, name, `load-${number}-platform`, { X: 0, Y: height, Z: 0 }, [rockCylinder(PLATFORM_RADIUS, PLATFORM_HEIGHT)]);
  const copies = objects.map((object, index) => {
    // On three rings, a little above the platform.
    const angle = (index / objects.length) * Math.PI * 2;
    const radius = 8 + (index % 3) * 6;
    const place = { X: Math.cos(angle) * radius, Y: height + PLATFORM_HEIGHT + 1, Z: Math.sin(angle) * radius };
    return copyTo(map, object, `load-${number}-${index}`, place);
  });
  return [platform, ...copies];
}
