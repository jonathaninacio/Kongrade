/**
 * The game's barrel cannon that Kongrade makes copies of: the Lagoon's (LakeLevelStage), a `CannonBarrelSwitch` whose
 * link "CannonBarrelSwitch_CannonBarrel" holds its target (a `CannonBarrelTarget`, its shot's settings) and, in the
 * target's link "PlayerTargetPos", the point DK lands on (a `CommonPos`). With it go its "keep open" ground (an area
 * linked to the cannon's own "keep open" switch) and its preload lines. The recipe was validated in game for the
 * sublayers' return cannons: a landing point of our own works, and the
 * Lagoon's shot and end cameras (they look at a fixed point of the Lagoon) are turned off.
 *
 * And the barrel without a base (`LONE_BARREL`): the barrel alone, floating, that DK jumps into. The game places it 250
 * times; ours is a copy of the one by the Wild layer's Cranky, which worked in a mod as it is.
 *
 * Two users: a sublayer's return cannon (core/bnzon/placeSublayer.ts, aimed by the patcher at the floor above) and the
 * editor's Barrel (editor/viewer/modExport.ts, its landing placed by its author, its shot's settings chosen).
 */

import type { Vector3 } from "../voxel/voxelGrid.ts";

/** The Lagoon's cannon, and its "keep open" ground (`SwitchKeepOnPlayerGroundInArea`, an AreaCylinder 4 × 10 × 4). */
export const LAGOON_CANNON = {
  map: "LakeLevelStage",
  objectId: "c5b99e56-c137-4c95-81c1-85c6b01f4dd9",
  keepGround: "cb3129d3-64dc-4868-bb98-370fd62ad403",
  /** How far above the base its barrel floats, in metres (−160.97 for a base at −168.65). */
  barrelAbove: 7.68,
} as const;

/** The game's barrel without a base (WildLevelStage; a `CannonBarrelTargetGround` of its own, its landing linked to it). */
export const LONE_BARREL = { map: "WildLevelStage", objectId: "5b455800-65b7-4daf-882f-8ddd8bdc7143", landingLink: "Links.PlayerTargetPos.0" } as const;

/** What a map needs loaded for it (the lines the game's own maps have for theirs). */
export const LONE_BARREL_PRELOAD: readonly string[] = [
  "Pack/Actor/CannonBarrel.pack",
  "Pack/Actor/CannonBarrelTargetGround.pack",
  "Model/CannonBarrel.CannonBarrel.bfres",
  "AS/CannonBarrel.root.asb",
];

/** The cannon's target (its shot's settings) and the point DK lands on, as link paths from the cannon. */
export const CANNON_TARGET_LINK = "Links.CannonBarrelSwitch_CannonBarrel.0";
export const CANNON_LANDING_LINK = `${CANNON_TARGET_LINK}.Links.PlayerTargetPos.0`;

/** The keep-open area's base, under the cannon's place, as in the Lagoon (−179 for a cannon at −168.65). */
export const KEEP_GROUND_BELOW = 10.35;

/** What a map needs loaded for the cannon (the patch adds the lines to the map's preload list). */
export const CANNON_PRELOAD: readonly string[] = ["Pack/Actor/CannonBarrel.pack", "Pack/Actor/CannonBarrelSwitch.pack", "Model/CannonBarrelSwitch.CannonBarrelSwitch.bfres"];

/** A cannon's shot, as the copy of the Lagoon's gets it. */
export interface CannonShot {
  /**
   * Where DK lands: a place in the map (`at`, set as the landing's Translate), or an offset from the cannon's place
   * (`offset`, a `linkedOffsets` of the copy: a sublayer's placing moves and turns it with the cannon), with the way DK
   * faces there (`facing`, `landingTurn`).
   */
  readonly landing: { readonly at: Vector3 } | { readonly offset: Vector3; readonly facing: number };
  /** The target's `ParabolaHeight` (metres); absent: the Lagoon's (5). */
  readonly arcHeight?: number;
  /** The target's `IsFast`; absent: the Lagoon's (false). */
  readonly fast?: boolean;
  /** The target's `IsDirect` (a straight shot); absent: the Lagoon's (false). */
  readonly straight?: boolean;
  /** The target's `IsFukan`: DK slows down at the top; absent: the Lagoon's (false). */
  readonly slow?: boolean;
  /** The target's `IsShootNoWait`: it shoots by itself once DK is inside; absent: it waits for the player, as both models. */
  readonly itself?: boolean;
  /**
   * A barrel with a base: how far its barrel leans from straight up, towards its landing (degrees). The game stands it up
   * again without `IsKeepPose`; leaning the base does nothing (in game, 2026-12-23). Absent: upright, as the Lagoon's.
   */
  readonly lean?: number;
  /**
   * The barrel without a base it shoots into, by the seed of its copy, which an earlier operation made: held in the link
   * `NEXT_BARREL_LINK` and no longer placed on its own, as the game writes its chains (52 read in 10 maps); the landing
   * point then goes. Absent: it shoots to its landing.
   */
  readonly next?: string;
}

/** A barrel's link to the next one of its chain, and what the game writes in it. */
const NEXT_BARREL_LINK = "Links.CannonBarrelTarget_NextBarrel";
const NEXT_BARREL_LABEL = "次のタル大砲";

/** The seed of a lone barrel's copy (`loneBarrelCopy`), for the barrel that shoots into it. */
export function loneBarrelSeed(seed: string): string {
  return `${seed}/barrel`;
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const f32 = (value: number): { $f32: number } => ({ $f32: round3(value) });
const at = (point: Vector3): { X: number; Y: number; Z: number } => ({ X: round3(point[0]), Y: round3(point[1]), Z: round3(point[2]) });

/**
 * The landing point turned the way of the shot (`facing`, degrees around the vertical), as the game's: 195 of its 229
 * shots along the ground, read in all its maps. A copy that keeps its model's turn sends DK that way at the end of the
 * shot: 136° off, DK left a straight line for the left (seen in game).
 */
function landingTurn(link: string, facing: number): Record<string, unknown> {
  return { [`${link}.Rotate.X`]: f32(0), [`${link}.Rotate.Y`]: f32(facing), [`${link}.Rotate.Z`]: f32(0) };
}

/** The link that holds an object ("Links.PlayerTargetPos" of "Links.PlayerTargetPos.0"). */
const linkOf = (path: string): string => path.replace(/\.\d+$/, "");

/** A shot's fields, on the target they are written to (`prefix`: its link path from the copy, or nothing). */
function shotFields(shot: CannonShot, prefix: string): Record<string, unknown> {
  return {
    // Off: the copied object's shot and end cameras are for its own place (on, they were wrong all along the flight).
    [`${prefix}IsUseCameraShoot`]: { $bool: false },
    [`${prefix}IsUseCameraEnd`]: { $bool: false },
    ...(shot.arcHeight === undefined ? {} : { [`${prefix}ParabolaHeight`]: f32(shot.arcHeight) }),
    ...(shot.fast === undefined ? {} : { [`${prefix}IsFast`]: { $bool: shot.fast } }),
    ...(shot.straight === undefined ? {} : { [`${prefix}IsDirect`]: { $bool: shot.straight } }),
    ...(shot.slow === undefined ? {} : { [`${prefix}IsFukan`]: { $bool: shot.slow } }),
    ...(shot.itself === true ? { [`${prefix}IsShootNoWait`]: { $bool: true } } : {}),
    ...(shot.next === undefined ? {} : { [`${prefix}${NEXT_BARREL_LINK}`]: [{ $node: shot.next, LinkType: "Normal", LinkLabel: NEXT_BARREL_LABEL }] }),
  };
}

/**
 * The copy a barrel without a base is made of, as a patch operation (JSON): the barrel at `position`, its landing
 * `offset` away. The game turns its own with their back to the landing (112 of the 150 that shoot along the ground), and
 * gives most of those that shoot straight up `IsFukan` (50 of 70): it slows DK at the top (in game, 2026-12-23: the same
 * barrel with it, then without). Ours have it only when their author asks for it (`slow`). The preload lines
 * (LONE_BARREL_PRELOAD) are the
 * caller's to add.
 */
export function loneBarrelCopy(
  seed: string,
  position: Vector3,
  facing: number,
  offset: Vector3,
  shot: Omit<CannonShot, "landing">,
  comment: string,
  where: Readonly<Record<string, unknown>>,
  scenarios: unknown,
): object {
  return {
    operation: "copyObject",
    fromMap: LONE_BARREL.map,
    fromList: "ObjectList",
    objectId: LONE_BARREL.objectId,
    ...where,
    scenarios,
    toList: "ObjectList",
    idSeed: loneBarrelSeed(seed),
    ...(shot.next === undefined
      ? { linkIdSeeds: { [LONE_BARREL.landingLink]: `${seed}/landing` } }
      : { remove: [linkOf(LONE_BARREL.landingLink)], takes: [shot.next] }),
    moveTo: at(position),
    ...(shot.next === undefined ? { linkedOffsets: { [LONE_BARREL.landingLink]: at(offset) } } : {}),
    set: {
      comment,
      "Rotate.X": f32(0),
      "Rotate.Y": f32((facing + 180) % 360),
      "Rotate.Z": f32(0),
      ...(shot.next === undefined ? landingTurn(LONE_BARREL.landingLink, facing) : {}),
      ...shotFields({ ...shot, slow: shot.slow === true, landing: { offset, facing } }, ""),
    },
  };
}

/**
 * The two copies a cannon is made of, as patch operations (JSON): the cannon (with its target, landing and keep-open
 * switch, each a new copy named from `seed`) at `position`, turned by `rotationY` around the vertical, and its keep-open
 * ground under it. `where` gives the map the copies go to ({ toMap } in a map's patch, nothing in a sublayer's). The
 * preload lines (CANNON_PRELOAD) are the caller's to add.
 */
export function cannonCopies(
  seed: string,
  position: Vector3,
  rotationY: number,
  shot: CannonShot,
  comments: { readonly cannon: string; readonly ground: string },
  where: Readonly<Record<string, unknown>>,
  scenarios: unknown,
): object[] {
  const landing = shot.landing;
  const landingSet =
    "at" in landing
      ? { [`${CANNON_LANDING_LINK}.Translate`]: { X: f32(landing.at[0]), Y: f32(landing.at[1]), Z: f32(landing.at[2]) } }
      : landingTurn(CANNON_LANDING_LINK, landing.facing);
  return [
    {
      operation: "copyObject",
      fromMap: LAGOON_CANNON.map,
      fromList: "ObjectList",
      objectId: LAGOON_CANNON.objectId,
      ...where,
      scenarios,
      toList: "ObjectList",
      idSeed: `${seed}/switch`,
      // Always there: not shown by a saved switch of the Lagoon.
      remove: ["Links.SwitchSaveAppear", ...(shot.next === undefined ? [] : [linkOf(CANNON_LANDING_LINK)])],
      linkIdSeeds: { [CANNON_TARGET_LINK]: `${seed}/target`, ...(shot.next === undefined ? { [CANNON_LANDING_LINK]: `${seed}/landing` } : {}), "Links.SwitchKeepOpen.0": `${seed}/keep` },
      ...(shot.next === undefined ? {} : { takes: [shot.next] }),
      moveTo: at(position),
      ...("offset" in landing && shot.next === undefined ? { linkedOffsets: { [CANNON_LANDING_LINK]: at(landing.offset) } } : {}),
      set: {
        comment: comments.cannon,
        "Rotate.X": f32(0),
        "Rotate.Y": f32(rotationY),
        "Rotate.Z": f32(0),
        ...(shot.next === undefined ? landingSet : {}),
        ...shotFields(shot, `${CANNON_TARGET_LINK}.`),
        ...(shot.lean === undefined
          ? {}
          : {
              [`${CANNON_TARGET_LINK}.Rotate.X`]: f32(shot.lean),
              [`${CANNON_TARGET_LINK}.Rotate.Y`]: f32(rotationY),
              [`${CANNON_TARGET_LINK}.Rotate.Z`]: f32(0),
              [`${CANNON_TARGET_LINK}.IsKeepPose`]: { $bool: true },
            }),
      },
    },
    {
      // Linked to the copied "keep open" switch (copied with the cannon just before: the link points to that copy).
      operation: "copyObject",
      fromMap: LAGOON_CANNON.map,
      fromList: "AreaList",
      objectId: LAGOON_CANNON.keepGround,
      ...where,
      scenarios,
      toList: "AreaList",
      idSeed: `${seed}/keep-ground`,
      moveTo: at([position[0], position[1] - KEEP_GROUND_BELOW, position[2]]),
      set: { comment: comments.ground },
    },
  ];
}
