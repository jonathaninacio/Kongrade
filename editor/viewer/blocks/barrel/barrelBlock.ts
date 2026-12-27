/**
 * The Barrel block: a barrel that shoots the player to a landing. The user places the barrel and its landing.
 *
 * A barrel always looks at its landing, and it is never stretched. It has a base that the player climbs on, or it
 * floats and the player jumps into it.
 */

import { pointFrom } from "../../../../core/geometry/affine.ts";
import { DEGREES } from "../../../../core/geometry/angles.ts";
import { stepBetween, type Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../../document/modDocument.ts";
import { freeName, placementWithId, withPlacementChanged } from "../../document/placementList.ts";
import { barrelOf, type BarrelShot, newShot, withTarget } from "./barrelShot.ts";

export const BARREL_KEY = "builtin:Barrel";
export const BARREL_NAME = "Barrel";
/** The model of the game that shows a barrel without a base in the editor. */
export const LONE_BARREL_MODEL = "CannonBarrel";

/** What the user can move: the barrel or its landing. */
export type BarrelPart = "barrel" | "landing";

/** A landing nearer than this to the vertical of the barrel has no direction, in metres. */
const NO_DIRECTION_DISTANCE = 1e-3;

export function isBarrel({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === BARREL_KEY;
}

export function newBarrel(position: Vector3): NewPlacement {
  return { assetKey: BARREL_KEY, label: BARREL_NAME, position, rotation: [0, 0, 0], scale: [1, 1, 1], barrel: newShot(position) };
}

/** A name that no barrel has. The user chooses the next barrel of a shot by its name. */
export function nextBarrelName({ placements }: Pick<ModDocument, "placements">): string {
  return freeName(BARREL_NAME, placements.filter(isBarrel));
}

/**
 * How much something is turned around the vertical to look at the landing, in degrees from 0 to 360. Right above or
 * below it, it stays as it was.
 */
export function facingOf(position: Vector3, landing: Vector3, previous: number): number {
  const [x, , z] = stepBetween(position, landing);
  return Math.hypot(x, z) < NO_DIRECTION_DISTANCE ? previous : (Math.atan2(x, z) / DEGREES + 360) % 360;
}

/** A barrel looks at its landing, and is not stretched. Any other element comes back as it is. */
export function aimedBarrel(placement: ModPlacement): ModPlacement {
  return isBarrel(placement)
    ? { ...placement, rotation: [0, facingOf(placement.position, barrelOf(placement).landing, placement.rotation[1]), 0], scale: [1, 1, 1] }
    : placement;
}

function withBarrelChanged(document: ModDocument, id: string, change: (barrel: ModPlacement) => ModPlacement): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isBarrel(placement) ? aimedBarrel(change(placement)) : placement));
}

export function withBarrel(document: ModDocument, id: string, barrel: BarrelShot): ModDocument {
  return withBarrelChanged(document, id, (placement) => ({ ...placement, barrel }));
}

/**
 * The mod with a barrel or its landing moved. The other one stays. A landing that the user moves is a place: it does
 * not follow anything any more.
 */
export function withBarrelPartMoved(document: ModDocument, id: string, part: BarrelPart, position: Vector3): ModDocument {
  return withBarrelChanged(document, id, (placement) =>
    part === "barrel" ? { ...placement, position } : { ...placement, barrel: { ...withTarget(barrelOf(placement), null), landing: position } },
  );
}

/** The mod with a barrel that shoots to a point of an element. The landing then follows the element. */
export function withBarrelToElement(
  document: ModDocument,
  id: string,
  element: Pick<ModPlacement, "id" | "position" | "rotation" | "scale">,
  point: Vector3,
): ModDocument {
  const barrel = placementWithId(document, id);
  if (barrel === undefined || !isBarrel(barrel)) {
    return document;
  }
  const shot = withTarget(barrelOf(barrel), { kind: "element", id: element.id, point: pointFrom(element, point) });
  return withBarrel(document, id, { ...shot, landing: point });
}
