/**
 * The slots of any element of a mod (`switchSlots.ts`).
 */

import { isVoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import type { CapturedElement } from "../catalogue/capturedAsset.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { AND_BLOCK_SLOTS, isSwitchAnd } from "./andBlock.ts";
import { slotsOfCopy, type SwitchSlot, WRITE_BLOCK_SLOTS } from "./switchSlots.ts";

/** `element` is what the placement is a copy of. It is null for a block of Kongrade. */
export function switchSlotsOf(
  placement: Pick<ModPlacement, "assetKey" | "solid">,
  element: Pick<CapturedElement, "links" | "unitName"> | null,
): readonly SwitchSlot[] {
  if (isSwitchAnd(placement)) {
    return AND_BLOCK_SLOTS;
  }
  if (isVoxelSolid(placement)) {
    return voxelSolidOf(placement).effect === "write" ? WRITE_BLOCK_SLOTS : [];
  }
  return element === null ? [] : slotsOfCopy(element);
}
