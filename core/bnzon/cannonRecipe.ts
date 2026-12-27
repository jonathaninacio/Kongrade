/**
 * The two barrels of the game that Kongrade copies, and the copies it makes of them.
 *
 * The first one is a cannon of the Lagoon: a barrel on a base. It has three parts, each held in a link of the one
 * before: the base, the barrel (which holds the settings of the shot), and the point where DK lands. An area next to
 * it, the
 * "keep ground", keeps the cannon open.
 *
 * The second one is a barrel of the Wild layer, without a base. It floats, and DK jumps into it.
 *
 * Two parts of Kongrade use them: the return cannon of a sublayer (core/bnzon/sublayer/returnCannon.ts), and the Barrel
 * of the editor (editor/viewer/export/barrelOperations.ts). Both barrels were tested in the game.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import { dataNumber } from "../formats/numbers.ts";
import { mapVector, type Vector3 } from "../geometry/vector3.ts";
import { copyOfGameObject, type GameObject } from "./writtenCopies.ts";
import type { CopyDestination, WrittenCopyObject } from "./writtenOperations.ts";
import { vectorFields, writtenBoolean, type WrittenFields, writtenFloat, type WrittenLink, writtenPoint } from "./writtenValues.ts";

const LAGOON = "LakeLevelStage";

/** The Lagoon's cannon, and the area that keeps it open. */
export const LAGOON_CANNON = {
  map: LAGOON,
  objectId: "c5b99e56-c137-4c95-81c1-85c6b01f4dd9",
  keepGround: "cb3129d3-64dc-4868-bb98-370fd62ad403",
  /** How far above its base the barrel floats, in metres. */
  barrelAbove: 7.68,
} as const;

/** The barrel without a base. Its landing point is in its link `landingLink`. */
export const LONE_BARREL = {
  map: "WildLevelStage",
  objectId: "5b455800-65b7-4daf-882f-8ddd8bdc7143",
  landingLink: "Links.PlayerTargetPos.0",
} as const;

/** The files that a map must load to show a barrel without a base. */
export const LONE_BARREL_PRELOAD: readonly string[] = [
  "Pack/Actor/CannonBarrel.pack",
  "Pack/Actor/CannonBarrelTargetGround.pack",
  "Model/CannonBarrel.CannonBarrel.bfres",
  "AS/CannonBarrel.root.asb",
];

/** The files that a map must load to show the cannon. */
export const CANNON_PRELOAD: readonly string[] = [
  "Pack/Actor/CannonBarrel.pack",
  "Pack/Actor/CannonBarrelSwitch.pack",
  "Model/CannonBarrelSwitch.CannonBarrelSwitch.bfres",
];

/** The barrel of the cannon, and its landing point, as paths from the base. */
export const CANNON_TARGET_LINK = "Links.CannonBarrelSwitch_CannonBarrel.0";
export const CANNON_LANDING_LINK = `${CANNON_TARGET_LINK}.Links.PlayerTargetPos.0`;

/** How far under the cannon the "keep ground" area is, in metres, as in the Lagoon. */
const KEEP_GROUND_BELOW = 10.35;

/** The link that holds the next barrel of a chain, and the name that the game's own editor shows for it. */
const NEXT_BARREL_LINK = "Links.CannonBarrelTarget_NextBarrel";
const NEXT_BARREL_LABEL = "次のタル大砲";

/** A cannon that is always there: without the saved switch that makes the Lagoon's one appear. */
const CANNON_BASE: GameObject = { map: LAGOON, list: "ObjectList", id: LAGOON_CANNON.objectId, remove: ["Links.SwitchSaveAppear"] };
const KEEP_GROUND: GameObject = { map: LAGOON, list: "AreaList", id: LAGOON_CANNON.keepGround };
const BARREL_ALONE: GameObject = { map: LONE_BARREL.map, list: "ObjectList", id: LONE_BARREL.objectId };

/** The settings of a shot. An absent one stays as it is on the barrel of the game. */
export interface ShotSettings {
  /** How high the arc goes, in metres: the game's `ParabolaHeight`. The Lagoon's cannon has 5. */
  readonly arcHeight?: number;
  /** The field `IsFast` of the game. */
  readonly fast?: boolean;
  /** True: the shot is a straight line, and not an arc. It is the field `IsDirect` of the game. */
  readonly straight?: boolean;
  /** True: DK slows down at the top of the arc. It is the field `IsFukan` of the game. */
  readonly slow?: boolean;
  /** The barrel shoots by itself once DK is inside: the game's `IsShootNoWait`. Otherwise it waits for the player. */
  readonly itself?: boolean;
  /**
   * The next barrel of a chain, by the seed of its copy. An earlier operation must have made that copy.
   *
   * The game keeps a next barrel inside the one before it. So the copy moves into the link `NEXT_BARREL_LINK`, and the
   * landing point goes away.
   */
  readonly next?: string;
}

/** Where a barrel without a base goes, and its shot. */
export interface LoneBarrel extends ShotSettings {
  readonly seed: string;
  readonly position: Vector3;
  /** The way of the shot, in degrees around the vertical. */
  readonly facing: number;
  /** The landing point, from the barrel. */
  readonly offset: Vector3;
  readonly comment: string;
}

/** Where a cannon goes, and its shot. */
export interface Cannon extends ShotSettings {
  readonly seed: string;
  readonly position: Vector3;
  /** Its turn around the vertical, in degrees. */
  readonly rotationY: number;
  /**
   * Where DK lands. Either a place of the map (`at`), or an offset from the cannon (`offset`) with the way DK then
   * faces. An offset turns and moves with the cannon when the patcher places its sublayer.
   */
  readonly landing: { readonly at: Vector3 } | { readonly offset: Vector3; readonly facing: number };
  /**
   * How far the barrel leans from straight up, towards its landing, in degrees. Absent: it stands straight.
   *
   * It is the barrel that leans, not the base: leaning the base changes nothing in the game.
   */
  readonly lean?: number | undefined;
  readonly comments: { readonly cannon: string; readonly ground: string };
}

/** The seed of the copy of a barrel without a base, for the barrel that shoots into it. */
export function loneBarrelSeed(seed: string): string {
  return `${seed}/barrel`;
}

const rounded = (vector: Vector3): Vector3 => mapVector(vector, dataNumber);
const flag = (value: boolean | undefined) => (value === undefined ? undefined : writtenBoolean(value));

/** The link that holds an object: "Links.PlayerTargetPos" for "Links.PlayerTargetPos.0". */
const linkOf = (path: string): string => path.replace(/\.\d+$/, "");

/** Turns something around the vertical. */
const turnFields = (path: string, degrees: number): WrittenFields => vectorFields(path, [0, dataNumber(degrees), 0]);

/**
 * Turns the landing point the way of the shot, as almost all the game's barrels do. DK leaves the end of a shot the way
 * its landing point faces: with the turn of the copied barrel, DK would leave a straight line to the side.
 */
const landingTurn = (link: string, facing: number): WrittenFields => turnFields(`${link}.Rotate`, facing);

/** The link that holds the next barrel of a chain. */
function nextBarrelLink(next: string): readonly WrittenLink[] {
  return [{ $node: next, LinkType: "Normal", LinkLabel: NEXT_BARREL_LABEL }];
}

/** The fields of a shot. `barrel` is the path from the copied object to its barrel, with its last dot. */
function shotFields(shot: ShotSettings, barrel: string): WrittenFields {
  return {
    // The two cameras of the copied barrel look at its own place in the game: they must be off.
    [`${barrel}IsUseCameraShoot`]: writtenBoolean(false),
    [`${barrel}IsUseCameraEnd`]: writtenBoolean(false),
    [`${barrel}ParabolaHeight`]: shot.arcHeight === undefined ? undefined : writtenFloat(dataNumber(shot.arcHeight)),
    [`${barrel}IsFast`]: flag(shot.fast),
    [`${barrel}IsDirect`]: flag(shot.straight),
    [`${barrel}IsFukan`]: flag(shot.slow),
    [`${barrel}IsShootNoWait`]: shot.itself === true ? writtenBoolean(true) : undefined,
    [`${barrel}${NEXT_BARREL_LINK}`]: shot.next === undefined ? undefined : nextBarrelLink(shot.next),
  };
}

/**
 * The copy that a barrel without a base is made of. The caller adds the files of `LONE_BARREL_PRELOAD`.
 *
 * The game turns such a barrel with its back to its landing, so this one is turned that way too.
 */
export function loneBarrelCopy(barrel: LoneBarrel, destination: CopyDestination): WrittenCopyObject {
  const { seed, facing, next } = barrel;
  const { landingLink } = LONE_BARREL;
  const isLast = next === undefined;
  return {
    ...copyOfGameObject(BARREL_ALONE, destination, loneBarrelSeed(seed), writtenPoint(rounded(barrel.position)), {
      comment: barrel.comment,
      ...turnFields("Rotate", (facing + 180) % 360),
      ...(isLast ? landingTurn(landingLink, facing) : {}),
      // The copied barrel has the slow top. So "no slow top" is always written.
      ...shotFields({ ...barrel, slow: barrel.slow === true }, ""),
    }),
    linkIdSeeds: isLast ? { [landingLink]: `${seed}/landing` } : undefined,
    linkedOffsets: isLast ? { [landingLink]: writtenPoint(rounded(barrel.offset)) } : undefined,
    remove: isLast ? undefined : [linkOf(landingLink)],
    takes: isLast ? undefined : [next],
  };
}

/**
 * The two copies that a cannon is made of: the cannon with its barrel, its landing point and its switch, then its "keep
 * ground" area. The caller adds the files of `CANNON_PRELOAD`.
 */
export function cannonCopies(cannon: Cannon, destination: CopyDestination): WrittenCopyObject[] {
  const [x, y, z] = cannon.position;
  const keepGround = writtenPoint(rounded([x, y - KEEP_GROUND_BELOW, z]));
  return [
    cannonBaseCopy(cannon, destination),
    // This area is linked to the switch of the cannon above. The patcher makes the link point to that copy.
    copyOfGameObject(KEEP_GROUND, destination, `${cannon.seed}/keep-ground`, keepGround, { comment: cannon.comments.ground }),
  ];
}

function cannonBaseCopy(cannon: Cannon, destination: CopyDestination): WrittenCopyObject {
  const { seed, landing, next, rotationY } = cannon;
  const isLast = next === undefined;
  return {
    ...copyOfGameObject(CANNON_BASE, destination, `${seed}/switch`, writtenPoint(rounded(cannon.position)), {
      comment: cannon.comments.cannon,
      ...turnFields("Rotate", rotationY),
      ...(isLast ? landingFields(landing) : {}),
      ...shotFields(cannon, `${CANNON_TARGET_LINK}.`),
      ...(cannon.lean === undefined ? {} : leanFields(cannon.lean, rotationY)),
    }),
    remove: [...(CANNON_BASE.remove ?? []), ...(isLast ? [] : [linkOf(CANNON_LANDING_LINK)])],
    linkIdSeeds: {
      [CANNON_TARGET_LINK]: `${seed}/target`,
      ...(isLast ? { [CANNON_LANDING_LINK]: `${seed}/landing` } : {}),
      "Links.SwitchKeepOpen.0": `${seed}/keep`,
    },
    linkedOffsets: isLast && "offset" in landing ? { [CANNON_LANDING_LINK]: writtenPoint(rounded(landing.offset)) } : undefined,
    takes: isLast ? undefined : [next],
  };
}

function landingFields(landing: Cannon["landing"]): WrittenFields {
  if ("offset" in landing) {
    return landingTurn(CANNON_LANDING_LINK, landing.facing);
  }
  const [x, y, z] = rounded(landing.at);
  return { [`${CANNON_LANDING_LINK}.Translate`]: { X: writtenFloat(x), Y: writtenFloat(y), Z: writtenFloat(z) } };
}

/** Leans the barrel of a cannon. Without `IsKeepPose`, the game stands it up again. */
function leanFields(lean: number, rotationY: number): WrittenFields {
  return {
    ...vectorFields(`${CANNON_TARGET_LINK}.Rotate`, rounded([lean, rotationY, 0])),
    [`${CANNON_TARGET_LINK}.IsKeepPose`]: writtenBoolean(true),
  };
}
