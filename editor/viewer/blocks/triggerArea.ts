/**
 * The Trigger area block: an invisible box. A script can start when the player enters it.
 *
 * The scale of the block is its size in metres. The export makes a copy of an area of the game that turns a switch on
 * when the player enters, and never off again. An area that no script uses is not in the export.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { freeName } from "../document/placementList.ts";
import { middleOfBoxOn, sizeWithin } from "./blockSizes.ts";

export const TRIGGER_AREA_KEY = "builtin:TriggerArea";
export const TRIGGER_AREA_NAME = "Trigger area";
/** Its colour in the 3D view (`docs/DESIGN.md`). */
export const TRIGGER_AREA_COLOR = "#3b82d9";

/** The longest name of an area. */
export const TRIGGER_AREA_NAME_MAX = 60;
/** The smallest and the largest side of an area, in metres. */
export const TRIGGER_AREA_SIZE_LIMITS = [1, 1000] as const;
/** The size of a new area, in metres. It is too high for the player to jump over it. */
const NEW_SIZE: Vector3 = [10, 8, 10];
const NEW_BELOW = 1;

/**
 * The area of the game that the export copies. Its side is 10 m when its scale is 1. `remove` is the link that the copy
 * does not keep.
 */
export const TRIGGER_AREA_MODEL = {
  map: "LakeLevelStage",
  list: "AreaList",
  id: "b9694fa1-871b-49cd-b7ee-ee9b8b4d9c23",
  metres: 10,
  remove: ["Links.SwitchAreaOn"],
} as const;

export function isTriggerArea({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === TRIGGER_AREA_KEY;
}

export function triggerAreasOf({ placements }: Pick<ModDocument, "placements">): ModPlacement[] {
  return placements.filter(isTriggerArea);
}

/** The Id of the area in the game is made from this. */
export function triggerAreaSeed({ id }: Pick<ModPlacement, "id">): string {
  return `${id}/trigger-area`;
}

export function triggerAreaSize(size: Vector3): Vector3 {
  return sizeWithin(size, TRIGGER_AREA_SIZE_LIMITS);
}

/** `at` is the point where the user clicked. */
export function newTriggerArea(document: Pick<ModDocument, "placements">, at: Vector3): NewPlacement {
  const label = freeName(TRIGGER_AREA_NAME, triggerAreasOf(document));
  return { assetKey: TRIGGER_AREA_KEY, label, position: middleOfBoxOn(at, NEW_SIZE, NEW_BELOW), rotation: [0, 0, 0], scale: NEW_SIZE };
}

/** Why an area cannot have this name. Null when it can. */
export function triggerAreaNameRefusal(name: string): string | null {
  const { length } = name.trim();
  if (length === 0) {
    return "A trigger area needs a name.";
  }
  return length > TRIGGER_AREA_NAME_MAX ? `A trigger area's name has ${TRIGGER_AREA_NAME_MAX} characters at most.` : null;
}
