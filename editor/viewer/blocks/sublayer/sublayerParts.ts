/**
 * The elements that every sublayer has or can have: the return cannon, the block of the mood, the floor boxes and the
 * two cameras.
 *
 * The user can delete the cannon and the mood. The other ones are fixed: a sublayer always has one of each.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement, SublayerDocument } from "../../document/modDocument.ts";
import { withPinnedPlacement } from "../../document/placementList.ts";
import { newWorldResetBlock } from "../../mood/worldMood.ts";
import { INTRO_CAMERA_KEY, RETURN_CAMERA_KEY, RETURN_CANNON_KEY, RETURN_CANNON_NAME, WORLD_RESET_KEY } from "../blockKeys.ts";
import { isMovingCamera, withIntroCamera, withReturnCamera } from "../cameras/movingCameras.ts";
import { floorBoxOf, withFloorBoxes } from "./floorBoxes.ts";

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
 * Why a block cannot be added. "sublayerOnly": the mod is not a sublayer. "alreadyThere": a sublayer has only one of
 * this block.
 */
export type BlockRefusal = "sublayerOnly" | "alreadyThere";

/** The mod with one more block of the catalogue, or why it cannot have it. */
export function withSublayerBlock(document: ModDocument, key: string, at: Vector3): ModDocument | BlockRefusal {
  if (key === WORLD_RESET_KEY) {
    return withPinnedPlacement(document, newWorldResetBlock(at, document.kind));
  }
  if (document.kind !== "sublayer") {
    return "sublayerOnly";
  }
  return key === RETURN_CANNON_KEY ? withPinnedPlacement(document, newReturnCannon(at)) : withFixedPlacement(document, key, at);
}

/** Adds the element as a new sublayer has it, then moves it to `at`. */
function withFixedPlacement(document: SublayerDocument, key: string, at: Vector3): SublayerDocument | BlockRefusal {
  if (document.placements.some(({ assetKey }) => assetKey === key)) {
    return "alreadyThere";
  }
  const added = withMissingPart(document, key);
  return { ...added, placements: added.placements.map((placement) => (placement.assetKey === key ? { ...placement, position: at } : placement)) };
}

function withMissingPart(document: SublayerDocument, key: string): SublayerDocument {
  switch (key) {
    case INTRO_CAMERA_KEY:
      return withIntroCamera(document);
    case RETURN_CAMERA_KEY:
      return withReturnCamera(document);
    default:
      return floorBoxOf({ assetKey: key }) === null ? document : withFloorBoxes(document);
  }
}
