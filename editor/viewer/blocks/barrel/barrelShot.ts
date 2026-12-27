/**
 * What a barrel does: where it shoots the player, and how.
 */

import type { NumberLimits } from "../../../../core/formats/readJson.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import type { ModPlacement } from "../../document/modDocument.ts";

/** Another barrel, or a point of an element. The point is in the frame of the element, so it moves with it. */
export type BarrelTarget = { readonly kind: "barrel"; readonly id: string } | { readonly kind: "element"; readonly id: string; readonly point: Vector3 };

export type BarrelShot = {
  /** Where the player lands. When the barrel shoots to something, the landing follows it (`barrelChains.ts`). */
  readonly landing: Vector3;
  /** How high the arc goes above the barrel and the landing, in metres. It is "ParabolaHeight" in the game. */
  readonly arcHeight: number;
  /** "IsFast" in the game. */
  readonly fast: boolean;
  /** True: the shot is a straight line. It is "IsDirect" in the game. */
  readonly straight: boolean;
  /** True: the player slows down at the top of the arc. It is "IsFukan" in the game. */
  readonly slow?: boolean | undefined;
  /** True: the barrel has no base. */
  readonly alone?: true | undefined;
  /** What the barrel shoots to. Undefined: a place. */
  readonly to?: BarrelTarget | undefined;
  /**
   * True: the barrel shoots as soon as the player is inside. Only a barrel without a base can. It is "IsShootNoWait" in
   * the game.
   */
  readonly itself?: true | undefined;
  /**
   * For a barrel that another barrel shoots to. True: the player sees it from the start. Undefined: the game hides it
   * until the player is in one of the barrels that shoot to it.
   */
  readonly visible?: true | undefined;
};

/** The lowest and the highest arc, in metres. The barrels of the game have 5 to 60. */
export const BARREL_ARC_LIMITS: NumberLimits = [0, 200];

/** The arc of a new barrel, in metres. The cannon of the game that Kongrade copies has the same one. */
const NEW_ARC_HEIGHT = 5;
/** The landing of a new barrel is this far in front of it, in metres. */
export const LANDING_AHEAD = 30;

export function newShot([x, y, z]: Vector3): BarrelShot {
  return { landing: [x, y, z + LANDING_AHEAD], arcHeight: NEW_ARC_HEIGHT, fast: false, straight: false };
}

export function barrelOf({ barrel, position }: Pick<ModPlacement, "position" | "barrel">): BarrelShot {
  return barrel ?? newShot(position);
}

/** The shot of a barrel with its base, or without it. A barrel with its base always waits for the player. */
export function withAlone(shot: BarrelShot, isAlone: boolean): BarrelShot {
  return withoutUndefined({ ...shot, alone: isAlone ? true : undefined, itself: isAlone ? shot.itself : undefined });
}

/**
 * The shot of a barrel that shoots by itself, or that waits for the player. Only a barrel without a base can shoot by
 * itself.
 */
export function withItself(shot: BarrelShot, shootsByItself: boolean): BarrelShot {
  return withoutUndefined({ ...shot, itself: shootsByItself && shot.alone === true ? true : undefined });
}

export function withVisible(shot: BarrelShot, isVisible: boolean): BarrelShot {
  return withoutUndefined({ ...shot, visible: isVisible ? true : undefined });
}

/** The shot to another barrel or to an element. Null: to the place where it lands now. */
export function withTarget(shot: BarrelShot, to: BarrelTarget | null): BarrelShot {
  return withoutUndefined({ ...shot, to: to ?? undefined });
}
