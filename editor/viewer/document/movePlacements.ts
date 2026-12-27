/**
 * Moves, turns and stretches the elements of a mod. Some blocks have rules: a region is never turned, for example.
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import { aimedBarrel } from "../blocks/barrel/barrelBlock.ts";
import { withBarrelsFollowing } from "../blocks/barrel/barrelChains.ts";
import { uprightCamera } from "../blocks/cameras/cameraBlock.ts";
import { dangerZoneSize, isDangerZone } from "../blocks/dangerZone.ts";
import { isRegion, regionSize } from "../blocks/region/regionBlock.ts";
import { isTriggerArea, triggerAreaSize } from "../blocks/triggerArea.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { withPlacementChanged } from "./placementList.ts";
import { withRoundedNumbers } from "./roundedNumbers.ts";

/** What moves of an element. What is not given stays as it is. */
export type Move = { readonly [Name in keyof Placement]?: Placement[Name] | undefined };

export function withPlacementTransformed(document: ModDocument, id: string, { position, rotation, scale }: Move): ModDocument {
  return withPlacementChanged(document, id, (placement) =>
    withItsRules({ ...placement, position: position ?? placement.position, rotation: rotation ?? placement.rotation, scale: scale ?? placement.scale }),
  );
}

/** The element as its rules let it be. */
function withItsRules(placement: ModPlacement): ModPlacement {
  if (isRegion(placement)) {
    return { ...placement, rotation: [0, 0, 0], scale: regionSize(placement.scale) };
  }
  if (isTriggerArea(placement)) {
    return { ...placement, scale: triggerAreaSize(placement.scale) };
  }
  if (isDangerZone(placement)) {
    return { ...placement, scale: dangerZoneSize(placement.scale) };
  }
  return uprightCamera(aimedBarrel(placement));
}

/**
 * The mod as it must be after any change. The barrels shoot to where their target is now, and the numbers are rounded.
 * A mod that is already right stays the same object.
 */
export function withTidiedPlacements(document: ModDocument): ModDocument {
  return withRoundedNumbers(withBarrelsFollowing(withRoundedNumbers(document)));
}
