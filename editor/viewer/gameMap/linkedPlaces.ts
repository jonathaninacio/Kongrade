/**
 * The places that some objects of the game have in their links: where a barrel shoots DK, and the second box of a
 * RecycleVoxel.
 */

import { numberOf } from "../../../core/formats/byml/bymlNumbers.ts";
import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { GameShot } from "./mapTypes.ts";
import { isTrueIn, placementOf, positionOf, targetsOf } from "./objectFields.ts";

/** A barrel without a base. It knows where it shoots. */
const BARREL = "CannonBarrelTarget";
/** A barrel on its base. The barrel itself is in a link of the base. */
const BARREL_ON_BASE = "CannonBarrelSwitch";

/**
 * The shot of a barrel. Null: the object is not a barrel, or the game does not say where it shoots. The barrels of the
 * bonus rooms (class "CannonBarrel") are like this.
 */
export function gameShotOf(object: BymlHash, className: string): GameShot | null {
  const barrel = barrelOf(object, className);
  if (barrel === undefined) {
    return null;
  }
  const landing = targetsOf(barrel, "PlayerTargetPos")[0] ?? targetsOf(barrel, "CannonBarrelTarget_NextBarrel")[0];
  if (landing === undefined) {
    return null;
  }
  return {
    from: positionOf(barrel),
    landing: positionOf(landing),
    arcHeight: numberOf(barrel.entries.get("ParabolaHeight")) ?? 0,
    straight: isTrueIn(barrel, "IsDirect"),
  };
}

function barrelOf(object: BymlHash, className: string): BymlHash | undefined {
  if (className === BARREL_ON_BASE) {
    return targetsOf(object, "CannonBarrelSwitch_CannonBarrel")[0];
  }
  return className === BARREL ? object : undefined;
}

/** The second box of a RecycleVoxel. It is only in a link, never in the lists of the map. */
export function recycleTargetOf(object: BymlHash): Placement | null {
  const target = targetsOf(object, "RecycleTarget")[0];
  return target === undefined ? null : placementOf(target);
}
