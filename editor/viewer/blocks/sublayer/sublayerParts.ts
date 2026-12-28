/**
 * The elements that every sublayer has or can have: the return cannon, the block of the mood, the floor boxes and the
 * two cameras.
 *
 * The user can delete the cannon and the mood. The other ones are fixed: a sublayer always has one of each.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../../document/modDocument.ts";
import { withPinnedPlacement } from "../../document/placementList.ts";
import { RETURN_CANNON_KEY, RETURN_CANNON_NAME } from "../blockKeys.ts";
import { isMovingCamera } from "../cameras/movingCameras.ts";
import { floorBoxOf } from "./floorBoxes.ts";

/** Where a new cannon looks, in degrees. The cannon of the game that it copies looks the same way. */
const NEW_CANNON_DIRECTION = 90;

/** The model of the game that shows the cannon in the editor. */
export const RETURN_CANNON_MODEL = "CannonBarrelSwitch";

export function isReturnCannon({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === RETURN_CANNON_KEY;
}

export function newReturnCannon(position: Vector3): NewPlacement {
  return { assetKey: RETURN_CANNON_KEY, label: RETURN_CANNON_NAME, position, rotation: [0, NEW_CANNON_DIRECTION, 0], scale: [1, 1, 1] };
}

/** True for the elements that the user cannot delete. */
export function isFixedPlacement(placement: Pick<ModPlacement, "assetKey">): boolean {
  return floorBoxOf(placement) !== null || isMovingCamera(placement);
}

/**
 * Why the cannon cannot be added. "sublayerOnly": the mod is not a sublayer. "alreadyThere": the sublayer has its
 * cannon.
 */
export type CannonRefusal = "sublayerOnly" | "alreadyThere";

/** The mod with its return cannon, or why it cannot have it. A sublayer has only one. */
export function withReturnCannon(document: ModDocument, at: Vector3): ModDocument | CannonRefusal {
  if (document.kind !== "sublayer") {
    return "sublayerOnly";
  }
  return document.placements.some(isReturnCannon) ? "alreadyThere" : withPinnedPlacement(document, newReturnCannon(at));
}
