/**
 * Reads what the AI wants to look at in its mod, and finds where to take the pictures from.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { type JsonFields, listOf, numberIn, ownFieldsOf, readThreeNumbers, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { groupMembers } from "../document/groups.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { groupOf, idsOf } from "./elements.ts";

/** One picture for each turn. */
export const MOST_LOOKS = 4;
const TURN_LIMITS = [-360, 360] as const;
/** In degrees above what is looked at. Straight above, the picture would have no top. */
const HEIGHT_LIMITS = [-85, 85] as const;
const DEFAULT_HEIGHT = 20;
/** In metres. */
export const LOOK_DISTANCES = [2, 3000] as const;
/** Leaves some room around what is looked at. */
const ROOM_AROUND = 1.1;

export interface AskedLook extends LookedAt, LookFrom {
  /** True: the view of the user goes there too. */
  readonly moveView: boolean;
}

interface LookedAt {
  /** What is looked at, in words. */
  readonly of: string;
  /** Empty for a point. */
  readonly ids: readonly string[];
  /** Null for elements. */
  readonly at: Vector3 | null;
}

interface LookFrom {
  readonly turns: readonly number[];
  readonly height: number;
  /** Null: as near as possible, with all of it in the picture. */
  readonly distance: number | null;
}

/** The AI gives the ids of some elements, the name of a group, or a point. */
export function askedLook(document: ModDocument, given: JsonObject): AskedLook {
  const fields = ownFieldsOf(given);
  return { ...lookedAt(document, given), ...lookFromOf(fields), moveView: fields.readIfGiven("moveView", readYesOrNo) ?? false };
}

function lookedAt(document: ModDocument, { ids, group, at }: JsonObject): LookedAt {
  if ([ids, group, at].filter((value) => value !== undefined).length !== 1) {
    throw new Error("Give one of these three: ids, the ids of elements, group, the name of a group, or at, a point.");
  }
  if (at !== undefined) {
    const point = readThreeNumbers(at, "at");
    return { of: point.join(", "), ids: [], at: point };
  }
  if (group !== undefined) {
    const name = groupOf(document, group);
    return { of: name, ids: groupMembers(document, name), at: null };
  }
  const chosen = idsOf(document, ids);
  return { of: chosen.join(", "), ids: chosen, at: null };
}

function lookFromOf({ readIfGiven }: JsonFields): LookFrom {
  const turns = readIfGiven("turns", listOf(numberIn(TURN_LIMITS))) ?? [0];
  if (turns.length === 0 || turns.length > MOST_LOOKS) {
    throw new Error(`turns must be a list of 1 to ${MOST_LOOKS} turns, in degrees.`);
  }
  return {
    turns,
    height: readIfGiven("height", numberIn(HEIGHT_LIMITS)) ?? DEFAULT_HEIGHT,
    distance: readIfGiven("distance", numberIn(LOOK_DISTANCES)) ?? null,
  };
}

/** Where to take a picture of `center` from. Turn 0 is on the side of +Z, and turn 90 on the side of +X. */
export function lookFrom(center: Vector3, turn: number, height: number, distance: number): Vector3 {
  const [around, above] = [turn * DEGREES, height * DEGREES];
  const away = distance * Math.cos(above);
  return [center[0] + away * Math.sin(around), center[1] + distance * Math.sin(above), center[2] + away * Math.cos(around)];
}

/**
 * How far to stand to see a whole ball of this radius. `fovy` is the angle that the camera sees, from top to bottom, in
 * degrees.
 */
export function framingDistance(radius: number, fovy: number): number {
  const [nearest, farthest] = LOOK_DISTANCES;
  const distance = (radius * ROOM_AROUND) / Math.sin((fovy / 2) * DEGREES);
  return Math.min(farthest, Math.max(nearest, distance));
}
