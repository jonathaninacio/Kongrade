/**
 * The placing of a sublayer mod (`kind: "sublayer"`) under the floor above it, by Kongrade Patcher at installation.
 * A sublayer's places are relative to its arrival tunnel; placed, it becomes a patch of the floor above's map:
 *   - it is turned around its arrival so that the arrival faces as the exit above (their arrows the same way), then its
 *     arrival goes where the exit tube above ends (its bottom, under the axis of the exit above): every place and turn of
 *     the sublayer follows (core/bnzon/turnAround.ts), and its operations change that map, in the scenarios of the
 *     floor above;
 *   - it is the next floor: the floor above's number + 1 (the Rhinodrome's own floor is 1100), given to its bananas;
 *   - its exit tunnel is made with the exit recipe of core/bnzon/patchTunnels.ts, open (a mod follows) or plugged (the
 *     last one), its tube down to under its death zone; open with no ground in its ring, the patcher closes it with a
 *     stopper (`PlacedSublayer.stopper`);
 *   - its death zone, a wide DeathArea slab (a copy of the Rhinodrome's) under the ring of its exit, catches a fall off
 *     the level (Catch falls off the level); the exit's tube goes through it, protected as any
 *     exit tube;
 *   - its invisible wall, the box DK cannot leave, joined to the floor above's by a passage around the tunnel
 *     (`worldWallOperations`); without one (a mod made before them), the level's own world border is widened to stay beyond
 *     the sublayer (`worldBorderOperations`);
 *   - its return cannons (operation "addReturnCannon") are made with the recipe validated in game (a copy of the
 *     Lagoon's cannon, its "keep open" ground and its preload entries), aimed at the rim of the
 *     exit tunnel above.
 */

import { parseBnzon } from "./parseBnzon.ts";
import { CANNON_PRELOAD, cannonCopies } from "./cannonRecipe.ts";
import { exitOperations, exitTubeTop, RHINODROME_EXIT_BOTTOM, stopperOperation, TUNNEL_RECIPE_STAGE, type ExitStopper } from "./patchTunnels.ts";
import { namespaceMark } from "./namespaceMark.ts";
import { computeUuid5, URL_NAMESPACE } from "../identity/uuid5.ts";
import { isTurnedSource, type BnzonOperation, type BnzonPatch, type FieldChange, type IntroRail, type PatchEnvEffect, type PatchEnvironment, type PatchFloorBox, type PatchFloorBoxes, type PatchTunnel, type SceneCamera } from "./bnzonTypes.ts";
import { BymlTypeCode, isBymlScalar, type BymlValue } from "../formats/byml/bymlTypes.ts";
import { turnPoint, turnRotation, wrapDegrees } from "./turnAround.ts";
import type { Vector3 } from "../voxel/voxelGrid.ts";
import { DEATH_ZONE_BELOW_EXIT, DEATH_ZONE_HEIGHT, DEATH_ZONE_WIDTH, FOG_BALL_HEIGHT, FOG_BALL_WIDTH, FOG_ZONE, sublayerDeathZone } from "./sublayerShared.ts";

/** The Rhinodrome's own floor (its MapCameraBorderArea's "Floor"); its sublayers are 1101, 1102… */
export const RHINODROME_FLOOR = 1100;
/** The Rhinodrome's own floor index (its FloorAreaCube's "FloorIdx"); its sublayers are 2, 3… */
export const RHINODROME_FLOOR_INDEX = 1;

/**
 * What makes a floor of a level, each piece copied from the
 * game by what it is, never by a mod's numbers:
 *   - the level's own floor area (the Rhinodrome's FloorAreaCube): the current floor for the game, with the level's own
 *     music and environment; only its floor index (the next one) and its priority (above the floors before) change;
 *   - the level's own map border (MapCameraBorderArea): its "Floor" the floor's number (the level's + n);
 *   - the floor's line in the level's banana list (a copy of its "Floor" line, its number changed): a map border whose
 *     floor is not declared there stops the game at loading;
 *   - a floor intro of the game (a FloorIntroCamera of a floor, not of a pocket: IsNoUseLevelIntro 0) and the ground area
 *     that turns its switch on when DK lands (SwitchOnPlayerGroundInArea): without them the floor area does not change
 *     the floor. The Rhinodrome has none, so the Lagoon's floor 2 ones are copied, moved together (as they stand to each
 *     other in the game), without what ties them to the Lagoon (its mission writer, its saved appear switch).
 */
const LEVEL_FLOOR_AREA = "2894db77-705e-41d2-9e8c-1207c175bf2c";
const LEVEL_MAP_BORDER = "1a891d73-f40b-4b7e-9611-ef89e65d0098";
/**
 * The Rhinodrome's environment file: a sublayer's own mood (patch "environment") is a profile added to it, named after
 * the sublayer's floor ("KgFloor1101"), which the sublayer's floor area names. Its LevelStart profile is not free: the
 * game shows it on the level's presentation shot.
 */
const LEVEL_ENVIRONMENT = "RaceLevel";
const LEVEL_BANANA_LIST = { file: "BananamondInfoList.alsarc.zs", member: "Race.ss__BananamondInfoList.bgyml", list: "Bananamond" } as const;
const FLOOR_INTRO = { map: "LakeLevelStage", id: "e0792da8-d848-45cd-a44e-1f39fcff5a86", at: [-10, -223.068, 12.5] as Vector3 } as const;
const FLOOR_LANDING = { map: "LakeLevelStage", id: "753575fe-04a6-43c1-8899-325f7c99f15e", at: [0, -253, 12.5] as Vector3 } as const;

/** How far under the death zone a sublayer's exit tube ends (where the next sublayer's arrival goes). */
const TUBE_UNDER_DEATH_ZONE = 10;
/** How far from its axis an exit's tube goes (metres): its hollow, its stone and its Seal. */
const EXIT_TUBE_REACH = 25;

/** The Rhinodrome's DeathArea (AreaCubeCenter: 10 m per unit of Scale, centred), copied as a sublayer's death zone. */
const DEATH_AREA = "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7";
/**
 * The Rhinodrome's WorldEndBorderArea: a cylinder DK cannot leave, 650 m of radius (AreaCylinder: 5 m per unit of Scale).
 * In game on 2026-12-23 it stopped DK in a sublayer too, 270 m under its base (a giant invisible wall right
 * in front of an island 653 m from its axis).
 */
const WORLD_BORDER = { id: "7b4181d6-9dce-4f00-92e8-469a5f84d82c", axis: [-100, 100], scale: 130, metres: 5 } as const;
/** How wide a sublayer makes it at least: as the death zones (2500 m), the last thing around a level. */
const WORLD_BORDER_WITH_SUBLAYERS = DEATH_ZONE_WIDTH / 10;
/** How far beyond a sublayer it stays, in metres: more than a big piece is long (it is placed by its lowest corner). */
const WORLD_BORDER_MARGIN = 300;
/**
 * The Lagoon's second floor's WorldEndBorderArea, a box centred on its place (AreaCubeCenter: 10 m per unit of Scale),
 * without a link: copied as a sublayer's invisible wall. The game does the same: most of its floors have their own,
 * overlapping those of the floors around, joined by a narrow one down the shaft in the Lagoon; DK is free inside any.
 */
const WALL_AREA = { map: "LakeLevelStage", id: "8922ffc7-7efd-4d25-a4dd-a678f91f3d10", metres: 10 } as const;
/** The passage between two floors' walls: this far around the tunnel's axis, above the ring above and under the arrival (metres). */
const PASSAGE_HALF_WIDTH = 40;
const PASSAGE_OVERLAP = 30;
/** How high the net at the bottom of a wall is, half of it inside the wall (metres): a fall ends there (`wallNet`). */
const WALL_NET_HEIGHT = 20;
/** A sublayer's wall always holds this much around its two tunnels: DK is never outside it on landing (metres). */
const WALL_AROUND_TUNNELS = PASSAGE_HALF_WIDTH;
/** Where the cannon lands DK: on the rim of the exit tube above, this far from its axis (17.5, a rim 15 to 18.2). */
const LANDING_FROM_AXIS = 17.5;

/**
 * Where a sublayer's exit tube ends, for an exit ring at height `exitY`: under its death zone; its own (`deathZone`, in the
 * same frame), when it reaches the tube and goes lower than the one by default.
 */
export function sublayerExitBottom(exitY: number, deathZone?: { readonly box: PatchFloorBox; readonly exit: Vector3 }): number {
  const usual = exitY - DEATH_ZONE_BELOW_EXIT - DEATH_ZONE_HEIGHT - TUBE_UNDER_DEATH_ZONE;
  if (deathZone === undefined) {
    return usual;
  }
  const { box, exit } = deathZone;
  const reaches = ([0, 2] as const).every((axis) => Math.abs(exit[axis] - box.position[axis]) <= box.scale[axis] * 5 + EXIT_TUBE_REACH);
  return reaches ? Math.min(usual, exitY + (box.position[1] - box.scale[1] * 5 - exit[1]) - TUBE_UNDER_DEATH_ZONE) : usual;
}

/** The floor a sublayer goes under: its map and the scenarios it is played in, its number, its exit tunnel and where that tunnel's tube ends. */
export interface FloorAbove {
  readonly map: string;
  readonly scenario: number;
  readonly scenarios: readonly number[];
  readonly floor: number;
  /** Its floor index ("FloorIdx" of its floor area). */
  readonly floorIndex: number;
  readonly exit: PatchTunnel;
  readonly bottom: number;
  /** The Scale X and Z of the map's world border, as the floors down to this one left it. */
  readonly worldBorder: number;
  /** The zones without height fog of the floors down to this one, in the map (`fogTwins`). */
  readonly fogZones: readonly FogZone[];
}

/**
 * "No stack": a risky mod (a game layer) without a tunnel OUT. Its tunnel OUT is only the way to
 * the custom sublayers; without it, no sublayer mod goes under it (the patcher refuses one after it in the list).
 */
export function isNoStack(patch: BnzonPatch): boolean {
  return patch.kind === "map" && patch.risky && patch.tunnels.exit === null;
}

/** The floor that a game layer's patch makes, for a sublayer to go under it: null when it declares no exit tunnel. */
export function floorAboveOf(patch: BnzonPatch): FloorAbove | null {
  const { exit } = patch.tunnels;
  if (patch.kind !== "map" || exit === null || patch.map !== TUNNEL_RECIPE_STAGE) {
    return null;
  }
  return { map: patch.map, scenario: patch.scenario, scenarios: patch.scenarios, floor: RHINODROME_FLOOR, floorIndex: RHINODROME_FLOOR_INDEX, exit, bottom: RHINODROME_EXIT_BOTTOM, worldBorder: WORLD_BORDER.scale, fogZones: [] };
}

/** A sublayer placed: its patch (of the floor above's map, its tunnels made), and the floor it makes for the next one. */
export interface PlacedSublayer {
  readonly patch: BnzonPatch;
  readonly floor: FloorAbove;
  /** What closes its open exit when none of its pieces puts ground there (`PatchSession`); null: plugged. */
  readonly stopper: ExitStopper | null;
}

const f32 = (value: number): { $f32: number } => ({ $f32: value });
const at = (point: Vector3): { X: number; Y: number; Z: number } => ({ X: point[0], Y: point[1], Z: point[2] });
const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const moved = (point: Vector3, offset: Vector3): Vector3 => [round3(point[0] + offset[0]), round3(point[1] + offset[1]), round3(point[2] + offset[2])];

/** Where a return cannon lands DK: on the rim of the exit tube `exit`, behind its arrow (the side it does not face). */
export function returnCannonLanding(exit: PatchTunnel): Vector3 {
  const turn = (exit.direction * Math.PI) / 180;
  return [round3(exit.position[0] - Math.sin(turn) * LANDING_FROM_AXIS), exit.position[1], round3(exit.position[2] - Math.cos(turn) * LANDING_FROM_AXIS)];
}

/** A return cannon at `position` (in the map), turned by `rotationY`, landing DK at `landing`, as patch operations (JSON). */
function returnCannonOperations(seed: string, position: Vector3, rotationY: number, landing: Vector3, map: string, scenarios: readonly number[]): object[] {
  // The Lagoon's cannon (core/bnzon/cannonRecipe.ts), its own shot but for the landing (and its cameras, off).
  return [
    ...cannonCopies(seed, position, rotationY, { landing: { at: landing } }, { cannon: "MOD: return cannon (up to the floor above)", ground: "MOD: return cannon's ground (keeps it open)" }, { toMap: map, scenarios }),
    { operation: "addPreloadEntries", map, scenarios, entries: CANNON_PRELOAD },
  ];
}

/**
 * The boxes of a sublayer made before they were declared: the floor area and the map border around both tunnels (a cube
 * from the arrival to below the exit), the landing under the arrival, at the exit's height.
 */
export function defaultFloorBoxes(exit: Vector3): PatchFloorBoxes {
  const centre: Vector3 = [round3(exit[0] / 2), round3(exit[1] / 2), round3(exit[2] / 2)];
  const side = Math.max(30, round3((Math.max(Math.abs(exit[0]), Math.abs(exit[1]), Math.abs(exit[2])) + 100) / 10));
  const cube = { position: centre, scale: [side, side, side] as Vector3 };
  return { mapBorder: cube, floorArea: cube, landing: { position: [0, exit[1], 0], scale: [6, 2, 6] } };
}

/** The pieces that make the sublayer a floor of its level (see LEVEL_FLOOR_AREA), as patch operations (JSON). */
function floorOperations(
  boxes: PatchFloorBoxes,
  introCamera: Vector3 | undefined,
  introCameraSet: Readonly<Record<string, unknown>> | undefined,
  introExtra: {
    readonly set?: Readonly<Record<string, unknown>> | undefined;
    readonly preload?: readonly string[] | undefined;
    readonly rail?: IntroRail | undefined;
    /** The camera of a save that starts again here, when it is not the intro's: its point and its rail. */
    readonly returnCamera?: Vector3 | undefined;
    readonly returnRail?: IntroRail | undefined;
    readonly idNamespace: string;
  },
  environment: PatchEnvironment | undefined,
  envEffect: PatchEnvEffect | undefined,
  placing: Placing,
  floor: number,
  floorIndex: number,
  map: string,
  scenarios: readonly number[],
): object[] {
  const box = (seed: string, fromMap: string, objectId: string, where: PatchFloorBox, set: Record<string, unknown>, remove: readonly string[] = []): object => ({
    operation: "copyObject",
    fromMap,
    fromList: "AreaList",
    objectId,
    toMap: map,
    scenarios,
    toList: "AreaList",
    idSeed: `sublayer/${seed}`,
    ...(remove.length === 0 ? {} : { remove }),
    moveTo: at(placed(where.position, placing)),
    set: {
      ...set,
      "Rotate.X": f32(0),
      "Rotate.Y": f32(placing.turn),
      "Rotate.Z": f32(0),
      "Scale.X": f32(where.scale[0]),
      "Scale.Y": f32(where.scale[1]),
      "Scale.Z": f32(where.scale[2]),
    },
  });
  // The intro stands to its ground area as in the game: both moved together onto the landing.
  const landing = placed(boxes.landing.position, placing);
  const intro: Vector3 = turnPoint(
    [landing[0] + FLOOR_INTRO.at[0] - FLOOR_LANDING.at[0], landing[1] + FLOOR_INTRO.at[1] - FLOOR_LANDING.at[1], landing[2] + FLOOR_INTRO.at[2] - FLOOR_LANDING.at[2]],
    landing,
    placing.turn,
  );
  // The point the intro camera turns around (its KeyMoveCameraZoom link). Given before the copy is turned (turnY turns
  // its links too, around the intro), so it is set turned back by as much.
  const focusOf = (point: Vector3 | undefined) => {
    if (point === undefined) {
      return null;
    }
    const [x, y, z] = turnPoint(placed(point, placing), intro, -placing.turn);
    return { X: f32(x), Y: f32(y), Z: f32(z) };
  };
  const focus = focusOf(introCamera);
  const returnFocus = focusOf(introExtra.returnCamera ?? introCamera);
  const rail = introRailParts({ landing: introExtra.rail, return: introExtra.returnRail ?? introExtra.rail }, placing, map, floor, introExtra.idNamespace);
  const cameraSet = rail === null ? introCameraSet : { ...(introCameraSet ?? {}), ...rail.cameraSet };
  return [
    box("floor-area", TUNNEL_RECIPE_STAGE, LEVEL_FLOOR_AREA, boxes.floorArea, {
      comment: `MOD: floor ${floor} (the level's own floor area, its index ${floorIndex})`,
      FloorIdx: { $i32: floorIndex },
      Priority: { $i32: floorIndex },
      ...(environment === undefined ? {} : { GraphicsEnvName: `KgFloor${floor}` }),
      // Its ambient effect: the level's forbidden, or another one (that the level then loads).
      ...(envEffect === undefined ? {} : envEffect === "none" ? { IsForbiddenEnvEffect: { $bool: true } } : { EnvEffectObjId: envEffect }),
    }),
    ...(envEffect === undefined || envEffect === "none" ? [] : [{ operation: "useEnvEffect", map, effect: envEffect }]),
    ...(environment === undefined
      ? []
      : [
          {
            operation: "useEnvironmentProfile",
            environment: LEVEL_ENVIRONMENT,
            name: `KgFloor${floor}`,
            fromEnvironment: environment.from,
            profile: environment.profile,
            ...(environment.kinds === undefined ? {} : { kinds: environment.kinds }),
            ...(environment.settings === undefined ? {} : { settings: environment.settings }),
            ...(environment.noGlow === true ? { noGlow: true } : {}),
            ...(environment.levelGrading === true ? { levelGrading: true } : {}),
          },
        ]),
    box("map-border", TUNNEL_RECIPE_STAGE, LEVEL_MAP_BORDER, boxes.mapBorder, { comment: `MOD: map of floor ${floor}`, Floor: { $i32: floor } }),
    { operation: "appendDataEntry", ...LEVEL_BANANA_LIST, copyWhere: { InfoType: "Floor", FloorNum: { $i32: RHINODROME_FLOOR } }, set: { FloorNum: { $i32: floor } } },
    {
      operation: "copyObject",
      fromMap: FLOOR_INTRO.map,
      fromList: "ObjectList",
      objectId: FLOOR_INTRO.id,
      toMap: map,
      scenarios,
      toList: "ObjectList",
      idSeed: "sublayer/floor-intro",
      remove: ["Links.MissionOpenWriter"],
      ...(cameraSet === undefined ? {} : { cameraSet }),
      ...(rail === null ? {} : { cameraFrom: rail.cameraFrom }),
      moveTo: at(intro),
      turnY: placing.turn,
      set: {
        comment: `MOD: intro of floor ${floor}`,
        // Both of its cameras (with one only, the camera did not move): a floor uses the level's intro
        // (IsNoUseLevelIntro 0), and moving its LevelIntroCamera was validated in game.
        ...(focus === null ? {} : { "Links.FloorIntroCamera.0.Translate": focus }),
        ...(returnFocus === null ? {} : { "Links.LevelIntroCamera.0.Translate": returnFocus }),
        // Their rail cameras (introCamera.rail, returnCamera.rail), then the patch's own changes to it, last (introCamera.set).
        ...(rail === null ? {} : rail.set),
        ...(introExtra.set ?? {}),
      },
    },
    // Its switch is the intro's (copied with it: the link points to that copy). Without the Lagoon's saved switch that
    // makes it appear (SwitchSaveAppear): a new saved switch is never on, so the area never came and the intro never
    // played (seen in game).
    box("landing", FLOOR_LANDING.map, FLOOR_LANDING.id, boxes.landing, { comment: `MOD: landing on floor ${floor} (plays its intro)` }, ["Links.SwitchSaveAppear"]),
    { operation: "addPreloadEntries", map, scenarios, entries: ["Pack/Actor/FloorIntroCamera.pack", ...(rail === null ? [] : [RAIL_CAMERA_PACK]), ...(introExtra.preload ?? [])] },
  ];
}

/** A sublayer's death zone, in its frame: its author's box, or the one by default under its exit ring. */
function deathZoneOf(box: PatchFloorBox | undefined, exit: Vector3): PatchFloorBox {
  const { center, size } = sublayerDeathZone(exit);
  return box ?? { position: center, scale: [size[0] / 10, size[1] / 10, size[2] / 10] };
}

/** A box that kills DK, in the sublayer's frame, as a patch operation (JSON): its death zone, or its wall's net. */
function deathZoneOperation(seed: string, comment: string, box: PatchFloorBox, placing: Placing, map: string, scenarios: readonly number[]): object {
  return {
    operation: "copyObject",
    fromMap: TUNNEL_RECIPE_STAGE,
    fromList: "AreaList",
    objectId: DEATH_AREA,
    toMap: map,
    scenarios,
    toList: "AreaList",
    idSeed: `sublayer/${seed}`,
    moveTo: at(placed(box.position, placing)),
    set: {
      comment,
      "Rotate.X": f32(0),
      // Turned with the sublayer, as Create shows it.
      "Rotate.Y": f32(placing.turn),
      "Rotate.Z": f32(0),
      "Scale.X": f32(box.scale[0]),
      "Scale.Y": f32(box.scale[1]),
      "Scale.Z": f32(box.scale[2]),
    },
  };
}

/**
 * A sublayer's invisible wall, as it is made: its author's box (in the sublayer's frame), widened where it leaves out
 * one of the two tunnels, or stops above the middle of its death zone (a fall is caught before its bottom).
 */
function wallHolding(box: PatchFloorBox, exit: Vector3, deathZone: PatchFloorBox | undefined): PatchFloorBox {
  const low = box.position.map((middle, axis) => middle - (box.scale[axis] ?? 0) * 5);
  const high = box.position.map((middle, axis) => middle + (box.scale[axis] ?? 0) * 5);
  const arrival: Vector3 = [0, 0, 0];
  for (const [x, y, z] of [arrival, exit]) {
    [x - WALL_AROUND_TUNNELS, y, z - WALL_AROUND_TUNNELS].forEach((side, axis) => (low[axis] = Math.min(low[axis] ?? 0, side)));
    [x + WALL_AROUND_TUNNELS, y, z + WALL_AROUND_TUNNELS].forEach((side, axis) => (high[axis] = Math.max(high[axis] ?? 0, side)));
  }
  low[1] = Math.min(low[1] ?? 0, deathZone?.position[1] ?? sublayerDeathZone(exit).center[1]);
  const middle = (axis: number): number => round3(((low[axis] ?? 0) + (high[axis] ?? 0)) / 2);
  const units = (axis: number): number => round3(((high[axis] ?? 0) - (low[axis] ?? 0)) / WALL_AREA.metres);
  return { position: [middle(0), middle(1), middle(2)], scale: [units(0), units(1), units(2)] };
}

/**
 * The net at the bottom of a sublayer's invisible `wall` (its frame): where its death zone leaves out a part of the wall,
 * a fall would end on the wall's bottom, DK alive and stuck. Null: the death zone is under all of it.
 */
function wallNet(wall: PatchFloorBox, zone: PatchFloorBox): PatchFloorBox | null {
  const under = ([0, 2] as const).every((axis) => Math.abs(wall.position[axis] - zone.position[axis]) + wall.scale[axis] * 5 <= zone.scale[axis] * 5 + 0.01);
  return under ? null : { position: [wall.position[0], round3(wall.position[1] - wall.scale[1] * 5), wall.position[2]], scale: [wall.scale[0], WALL_NET_HEIGHT / 10, wall.scale[2]] };
}

/**
 * A sublayer's invisible wall and the passage from the floor above's (around the tunnel, from above the exit's ring to
 * under the arrival), as patch operations (JSON).
 */
function worldWallOperations(box: PatchFloorBox, placing: Placing, above: FloorAbove, floor: number, map: string, scenarios: readonly number[]): object[] {
  const wall = (seed: string, comment: string, center: Vector3, turn: number, scale: Vector3): object => ({
    operation: "copyObject",
    fromMap: WALL_AREA.map,
    fromList: "AreaList",
    objectId: WALL_AREA.id,
    toMap: map,
    scenarios,
    toList: "AreaList",
    idSeed: `sublayer/${seed}`,
    moveTo: at(center),
    set: {
      comment,
      "Rotate.X": f32(0),
      "Rotate.Y": f32(turn),
      "Rotate.Z": f32(0),
      "Scale.X": f32(scale[0]),
      "Scale.Y": f32(scale[1]),
      "Scale.Z": f32(scale[2]),
    },
  });
  const [x, ring, z] = above.exit.position;
  const top = ring + PASSAGE_OVERLAP;
  const bottom = above.bottom - PASSAGE_OVERLAP;
  const across = (PASSAGE_HALF_WIDTH * 2) / WALL_AREA.metres;
  return [
    wall("world-wall", `MOD: invisible wall of floor ${floor} (DK cannot leave this box)`, placed(box.position, placing), placing.turn, box.scale),
    wall("world-wall-passage", `MOD: the way down to floor ${floor} (joins its invisible wall to the floor above's)`, [x, round3((top + bottom) / 2), z], 0, [across, round3((top - bottom) / WALL_AREA.metres), across]),
  ];
}

/**
 * The Scale of the world border that stays beyond a sublayer: its floor area, its exit and every element placed, even out
 * of its floor area (never less than `above`, the one it has). Sublayers that all go the same way widen it one by one.
 */
function worldBorderAround(floorArea: PatchFloorBox, placing: Placing, exit: Vector3, operations: readonly BnzonOperation[], above: number): number {
  const fromAxis = ([x, , z]: Vector3): number => Math.hypot(x - WORLD_BORDER.axis[0], z - WORLD_BORDER.axis[1]);
  let reach = Math.max(fromAxis(exit), fromAxis(placed(floorArea.position, placing)) + Math.hypot(floorArea.scale[0], floorArea.scale[2]) * 5);
  for (const operation of operations) {
    const place = "moveTo" in operation ? operation.moveTo : "position" in operation ? operation.position : null;
    if (place !== null && place !== undefined) {
      reach = Math.max(reach, fromAxis(place));
    }
  }
  return Math.max(above, WORLD_BORDER_WITH_SUBLAYERS, Math.ceil((reach + WORLD_BORDER_MARGIN) / WORLD_BORDER.metres));
}

/** The world border widened from the Scale `before` to `after`, as patch operations (JSON): none when it is the same. */
function worldBorderOperations(before: number, after: number, map: string, scenarios: readonly number[]): object[] {
  return before === after
    ? []
    : ["Scale.X", "Scale.Z"].map((field) => ({ operation: "setField", map, scenarios, list: "AreaList", objectId: WORLD_BORDER.id, field, expected: f32(before), value: f32(after) }));
}

/** A zone of the map without height fog, that a World mood block made: its place, its Scale and its turn around the vertical. */
export interface FogZone {
  readonly floor: number;
  readonly position: Vector3;
  readonly scale: Vector3;
  readonly turn: number;
}
/**
 * This near the middle between two floors, in metres of height, nothing is done for a place: it is 15 m under the ground of
 * a new sublayer, and a stack of those then needs no twin (the game itself has a dozen zones in a level at most).
 */
const FOG_BETWEEN_FLOORS = 40;

/** The fog zones that a sublayer's placed `operations` make. */
function fogZonesOf(operations: readonly BnzonOperation[], floor: number): FogZone[] {
  const zones: FogZone[] = [];
  for (const operation of operations) {
    if (operation.operation !== "copyObject" || operation.fromMap !== FOG_ZONE.map || operation.objectId !== FOG_ZONE.id || operation.moveTo === null) {
      continue;
    }
    const number = (name: string, absent: number): number => {
      const value = operation.set.find(({ field }) => field.join(".") === name)?.value;
      return value !== null && typeof value === "object" && "bytes" in value ? Buffer.from(value.bytes).readFloatLE(0) : absent;
    };
    zones.push({
      floor,
      position: operation.moveTo,
      scale: [number("Scale.X", 1), number("Scale.Y", 1), number("Scale.Z", 1)],
      turn: number("Rotate.Y", 0) + (operation.turnY ?? 0),
    });
  }
  return zones;
}

/**
 * The game applies one zone without fog at a time, the one whose middle is the nearest (13 places seen by the user in two
 * lots, 2026-12-23): in a wide floor, far from its zone's middle, the zone of the floor below was nearer, and the fog came
 * back. `own` gets a twin straight above (or under) the middle of `other`, at its own height and holding its whole box:
 * everywhere in its floor, a zone of its own is then the nearest. Null: `other` is never the nearest there.
 */
function fogTwin(own: FogZone, other: FogZone): Omit<FogZone, "floor"> | null {
  const apart = Math.abs(own.position[1] - other.position[1]);
  // The middle of the other zone, in the box's own directions; half the box's sides (its ball is larger).
  const [x, , z] = turnPoint([other.position[0] - own.position[0], 0, other.position[2] - own.position[2]], [0, 0, 0], -own.turn);
  const [wide, high, deep] = [(own.scale[0] * 5) / FOG_BALL_WIDTH, (own.scale[1] * 5) / FOG_BALL_HEIGHT, (own.scale[2] * 5) / FOG_BALL_WIDTH];
  // By how much, at most, a place of the box is nearer to the other middle: squares of the distances, heights apart.
  const nearer = 2 * (wide * Math.abs(x) + deep * Math.abs(z)) - x * x - z * z;
  if (nearer <= 2 * apart * Math.max(FOG_BETWEEN_FLOORS, apart / 2 - high)) {
    return null;
  }
  const wider = (side: number, offset: number): number => round3(side + (2 * Math.abs(offset) * FOG_BALL_WIDTH) / 10);
  return { position: [other.position[0], own.position[1], other.position[2]], scale: [wider(own.scale[0], x), own.scale[1], wider(own.scale[2], z)], turn: own.turn };
}

/** The twins that a new floor's fog zones and those of the floors above need (`fogTwin`), as patch operations (JSON). */
function fogTwinOperations(made: readonly FogZone[], above: readonly FogZone[], map: string, scenarios: readonly number[]): object[] {
  return made
    .flatMap((zone) => above.flatMap((other) => [[zone, other] as const, [other, zone] as const]))
    .flatMap(([own, other]) => {
      const twin = fogTwin(own, other);
      return twin === null ? [] : [{ own, other, twin }];
    })
    .map(({ own, other, twin }, index) => ({
      operation: "copyObject",
      fromMap: FOG_ZONE.map,
      fromList: "AreaList",
      objectId: FOG_ZONE.id,
      toMap: map,
      scenarios,
      toList: "AreaList",
      idSeed: `sublayer/fog-twin/${index + 1}`,
      moveTo: at(twin.position),
      set: {
        comment: `MOD: no height fog on floor ${own.floor}, over the middle of floor ${other.floor}'s zone`,
        "Rotate.X": f32(0),
        "Rotate.Y": f32(twin.turn),
        "Rotate.Z": f32(0),
        "Scale.X": f32(twin.scale[0]),
        "Scale.Y": f32(twin.scale[1]),
        "Scale.Z": f32(twin.scale[2]),
      },
    }));
}

/** How a sublayer is put in the map: turned around its arrival (the origin) by `turn` degrees, then moved by `offset`. */
interface Placing {
  readonly offset: Vector3;
  readonly turn: number;
}

/** A place of the sublayer (relative to its arrival) in the map. */
function placed(point: Vector3, placing: Placing): Vector3 {
  return moved(turnPoint(point, [0, 0, 0], placing.turn), placing.offset);
}

/** A fixed camera of the sublayer in the map: what it looks at moved, and turned as everything around it. */
function turnedCamera(camera: SceneCamera, placing: Placing, turn: number): SceneCamera {
  return { ...camera, lookAt: placed(camera.lookAt, placing), angleH: wrapDegrees(camera.angleH + turn) };
}

function float32Of(value: BymlValue): number | null {
  return isBymlScalar(value) && value.typeCode === BymlTypeCode.float32 ? new DataView(value.bytes.buffer, value.bytes.byteOffset, 4).getFloat32(0, true) : null;
}

function float32Value(value: number): BymlValue {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

/**
 * The changes of a talking NPC with its "Rotate" (as Create writes it: its three axes) turned; without them its own
 * rotation is not known here, and it is left as it is.
 */
function turnedRotateChanges(set: readonly FieldChange[], turn: number): readonly FieldChange[] {
  const axes = ["X", "Y", "Z"].map((axis) => set.find(({ field }) => field.length === 2 && field[0] === "Rotate" && field[1] === axis));
  const values = axes.map((change) => (change === undefined ? null : float32Of(change.value)));
  if (turn === 0 || values.some((value) => value === null)) {
    return set;
  }
  const turned = turnRotation(values as unknown as Vector3, turn);
  return set.map((change) => {
    const index = axes.indexOf(change);
    return index < 0 ? change : { field: change.field, value: float32Value(turned[index]!) };
  });
}

/** One operation of the sublayer, in the map of the floor above, turned and moved as `placing` says. */
function placedOperation(operation: BnzonOperation, placing: Placing, map: string, scenarios: readonly number[], floor: number): BnzonOperation | null {
  const { turn } = placing;
  switch (operation.operation) {
    case "copyObject":
      return operation.moveTo === null
        ? { ...operation, toMap: map, scenarios }
        : { ...operation, ...(operation.camera === undefined ? {} : { camera: turnedCamera(operation.camera, placing, turn) }), toMap: map, scenarios, moveTo: placed(operation.moveTo, placing), turnY: (operation.turnY ?? 0) + turn };
    case "addVoxelPiece": {
      const { source } = operation;
      const position = placed(operation.position, placing);
      if (isTurnedSource(source)) {
        const rainfalls = source.rainfalls.map((rain) => ({ ...rain, center: placed(rain.center, placing), rotation: turnRotation(rain.rotation, turn) }));
        return { ...operation, map, scenarios, position, source: { ...source, rotation: turnRotation(source.rotation, turn), rainfalls } };
      }
      return { ...operation, map, scenarios, position, rotationY: wrapDegrees(operation.rotationY + turn) };
    }
    case "addTalkingNpc":
      // Copied from its own map (fromMap), or from the floor above's.
      return {
        ...operation,
        map,
        scenarios,
        fromMap: operation.fromMap ?? map,
        moveTo: placed(operation.moveTo, placing),
        set: turnedRotateChanges(operation.set, turn),
        // Its scene's camera turns with the sublayer, as everything it looks at.
        ...(operation.scene === undefined || operation.scene === null
          ? {}
          : {
              scene: {
                ...operation.scene,
                camera: turnedCamera(operation.scene.camera, placing, turn),
              },
            }),
      };
    case "addBanana":
      // Copied from its own map (fromMap), put in the floor above's, on the sublayer's floor.
      return {
        ...operation,
        map,
        scenarios,
        floor,
        fromMap: operation.fromMap ?? map,
        moveTo: placed(operation.moveTo, placing),
        set: turnedRotateChanges(operation.set, turn),
      };
    case "addPreloadEntries":
    case "copySwitch":
      return { ...operation, map, ...("scenarios" in operation ? { scenarios } : {}) };
    case "setDataValue":
    case "appendDataEntry":
    case "useEnvironmentProfile":
    case "useEnvEffect":
    case "addVoxelNpcShape":
      return operation;
    case "addReturnCannon":
      // Made apart: it needs the floor above.
      return null;
    case "setField":
    case "removeObject":
    case "addObject":
    case "bakeVoxelShapes":
      throw new Error(`a sublayer cannot hold "${operation.operation}" (it changes or bakes into what the map already has).`);
  }
}

/**
 * The sublayer `patch` placed under `above`: its arrival where the tube above ends, its tunnels and death zone made, its
 * exit `plugged` when no mod follows it.
 */
export function placeSublayer(patch: BnzonPatch, above: FloorAbove, plugged: boolean): PlacedSublayer {
  const { exit } = patch.tunnels;
  if (patch.kind !== "sublayer" || exit === null) {
    throw new Error(`"${patch.name}" is not a sublayer mod with an exit tunnel.`);
  }
  // Turned so that its arrival faces as the exit above (the player comes down that way),
  // its arrival where the tube above ends.
  const arrivalDirection = patch.tunnels.arrival?.direction ?? 0;
  const placing: Placing = {
    offset: [above.exit.position[0], above.bottom, above.exit.position[2]],
    turn: wrapDegrees(above.exit.direction - arrivalDirection),
  };
  const floor = above.floor + 1;
  const floorIndex = above.floorIndex + 1;
  const { map, scenarios } = above;
  const placedExit: PatchTunnel = { ...exit, position: placed(exit.position, placing), direction: wrapDegrees(exit.direction + placing.turn) };
  const floorBoxes = patch.floorBoxes ?? defaultFloorBoxes(exit.position);
  const { worldWall, deathZone } = floorBoxes;
  const wall = worldWall === undefined ? null : wallHolding(worldWall, exit.position, deathZone);
  const net = wall === null ? null : wallNet(wall, deathZoneOf(deathZone, exit.position));
  // Its exit tube ends under all that kills on its way.
  const bottom = round3(Math.min(...[deathZone, net ?? undefined].map((box) => sublayerExitBottom(placedExit.position[1], box === undefined ? undefined : { box, exit: exit.position }))));
  const landing = returnCannonLanding(above.exit);

  const operations: BnzonOperation[] = [];
  const made: object[] = [];
  patch.operations.forEach((operation, index) => {
    try {
      const inMap = placedOperation(operation, placing, map, scenarios, floor);
      if (inMap !== null) {
        operations.push(inMap);
      } else if (operation.operation === "addReturnCannon") {
        const position = placed(operation.position, placing);
        made.push(...returnCannonOperations(operation.idSeed, position, wrapDegrees(operation.rotationY + placing.turn), landing, map, scenarios));
      }
    } catch (error: unknown) {
      throw new Error(`"${patch.name}", operation ${index + 1}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  // Its own wall; or, in a mod made before them, the level's border widened around it.
  const worldBorder = wall !== null ? above.worldBorder : worldBorderAround(floorBoxes.floorArea, placing, placedExit.position, operations, above.worldBorder);
  made.push(...(wall !== null ? worldWallOperations(wall, placing, above, floor, map, scenarios) : worldBorderOperations(above.worldBorder, worldBorder, map, scenarios)));
  made.push(...floorOperations(floorBoxes, patch.introCamera, patch.introCameraSet, { set: patch.introSet, preload: patch.introPreload, rail: patch.introRail, returnCamera: patch.returnCamera, returnRail: patch.returnRail, idNamespace: patch.idNamespace }, patch.environment, patch.envEffect, placing, floor, floorIndex, map, scenarios));
  made.push(deathZoneOperation("death-zone", "MOD: sublayer death zone (catches a fall off the level)", deathZoneOf(deathZone, exit.position), placing, map, scenarios));
  if (net !== null) {
    made.push(deathZoneOperation("world-wall-net", "MOD: the net of the invisible wall (a fall beside the death zone ends here)", net, placing, map, scenarios));
  }
  const fogZones = fogZonesOf(operations, floor);
  made.push(...fogTwinOperations(fogZones, above.fogZones, map, scenarios));
  const exitName = `Kg${namespaceMark(patch.idNamespace)}_TunnelOut`;
  made.push(...exitOperations(placedExit, scenarios, "sublayer-exit", exitName, plugged, bottom, false));

  // The made operations, written as a patch writes them, checked as any patch's.
  const checked = (written: readonly object[]): readonly BnzonOperation[] =>
    parseBnzon(
      JSON.stringify({
        format: "bnzon",
        formatVersion: 1,
        recompVersion: patch.recompVersion,
        game: patch.game,
        gameVersion: patch.gameVersion,
        tool: patch.tool,
        name: patch.name,
        author: patch.author,
        idNamespace: patch.idNamespace,
        map,
        scenario: above.scenario,
        operations: written,
      }),
    ).operations;
  const stone = plugged ? undefined : checked([stopperOperation(placedExit, scenarios, "sublayer-exit", exitName)])[0];
  const placedPatch: BnzonPatch = {
    ...patch,
    kind: "map",
    map,
    scenario: above.scenario,
    scenarios,
    tunnels: { arrival: null, exit: null },
    // The made operations first: the floor's line in the banana list must be there before the sublayer's bananas.
    operations: [...checked(made), ...operations],
  };
  const stopper = stone?.operation === "addVoxelPiece" ? { tube: exitTubeTop(placedExit), piece: stone } : null;
  return { patch: placedPatch, floor: { map, scenario: above.scenario, scenarios, floor, floorIndex, exit: placedExit, bottom, worldBorder, fogZones: [...above.fogZones, ...fogZones] }, stopper };
}

// ---------- The floor intro's rail camera ----------

/**
 * The intro's two camera links (a KeyMoveCameraZoom each in the Lagoon's intro), and the part of the seeds that names
 * their rails' objects: the first is played on landing, the second when the player comes back to the sublayer's
 * checkpoint from a save (seen in game, 2026-12-22: left as the Lagoon's, it showed the sky from under the ground).
 * Each shows its own rail; the second the author's intro when the patch gives it none (no "returnCamera").
 */
const INTRO_CAMERAS = [
  { link: "Links.FloorIntroCamera.0", seed: "intro-rail", moment: "landing" },
  { link: "Links.LevelIntroCamera.0", seed: "return-rail", moment: "return" },
] as const;
/** The game's only rail camera (MeltLevelStage): its ticket is the one the intro's camera takes ("cameraFrom"). */
const RAIL_CAMERA = { map: "MeltLevelStage", objectId: "8719cc9e-4cec-4ce8-82f1-89aecff38a13" } as const;
const RAIL_CAMERA_CLASS = "KeyMoveCameraRailMove";
const RAIL_CAMERA_PACK = `Pack/Actor/${RAIL_CAMERA_CLASS}.pack`;

/** The angles and distance of a camera at `camera` looking at `target`, as the game's tickets say them. */
function railAngles(camera: Vector3, target: Vector3): { angleH: number; angleV: number; distance: number } {
  const [dx, dy, dz] = [camera[0] - target[0], camera[1] - target[1], camera[2] - target[2]];
  const distance = Math.hypot(dx, dy, dz);
  return {
    angleH: (Math.atan2(dx, dz) * 180) / Math.PI,
    angleV: distance < 1e-6 ? 0 : (Math.asin(dy / distance) * 180) / Math.PI,
    distance,
  };
}

/** The intro's two cameras made rail cameras (`introRailPart`), each on its rail: what each changes, together (null: neither has one). */
function introRailParts(rails: { readonly landing: IntroRail | undefined; readonly return: IntroRail | undefined }, placing: Placing, map: string, floor: number, idNamespace: string): IntroRailPart | null {
  const parts = INTRO_CAMERAS.flatMap(({ link, seed, moment }) => {
    const rail = rails[moment];
    return rail === undefined ? [] : [introRailPart(link, seed, rail, placing, map, floor, idNamespace)];
  });
  if (parts.length === 0) {
    return null;
  }
  return {
    set: Object.assign({}, ...parts.map((part) => part.set)) as Record<string, unknown>,
    cameraSet: Object.assign({}, ...parts.map((part) => part.cameraSet)) as Record<string, unknown>,
    cameraFrom: Object.assign({}, ...parts.map((part) => part.cameraFrom)) as Record<string, unknown>,
  };
}

/** What makes a camera of the intro's copy a rail camera: its fields, its ticket's, and the ticket it takes. */
interface IntroRailPart {
  readonly set: Record<string, unknown>;
  readonly cameraSet: Record<string, unknown>;
  readonly cameraFrom: Record<string, unknown>;
}

/**
 * One of the intro's zoom cameras made the game's rail camera (as Lot camera intro 3-1, seen turning in game): its link renamed
 * and given a rail through the keys' targets (where it looks, in the world: the rail is not turned with the copy, its
 * points hold no link), its ticket the game's rail camera's with a point per key (angles and distance from its target,
 * each AngleH taken nearest the one before: the turn goes the short way, a GUESS for 3 keys or more).
 */
function introRailPart(link: string, railSeed: string, rail: IntroRail, placing: Placing, map: string, floor: number, idNamespace: string): IntroRailPart {
  const namespace = computeUuid5(URL_NAMESPACE, idNamespace);
  const id = (seed: string): string => computeUuid5(namespace, `sublayer/floor-${floor}/${railSeed}/${seed}`);
  const keys = rail.keys.map((key) => ({ camera: placed(key.camera, placing), target: placed(key.target, placing) }));
  const vector = (point: Vector3): Record<string, { $f32: number }> => ({ X: f32(point[0]), Y: f32(point[1]), Z: f32(point[2]) });
  const unit = (name: string) => ({ ObjectName: name, ParameterClassName: name, UnitConfig: { DisplayName: name, ParameterConfigName: name }, UnitConfigName: name });
  const railGuid = id("rail/guid");
  const railObject = {
    DisplayName: "MOD intro rail",
    Guid: railGuid,
    Id: id("rail"),
    IsClosed: { $bool: false },
    ...unit("Rail"),
    PlacementDepth: { $i32: 1 },
    PlacementFileName: map,
    PlacementPrefabId: id("rail/prefab"),
    PreviousIds: [railGuid],
    RailPoints: keys.map(({ target }, index) => {
      const guid = id(`point-${index}/guid`);
      return {
        ControlPoints: [vector(target), vector(target)],
        DisplayName: "MOD intro rail",
        Guid: guid,
        Id: id(`point-${index}`),
        ...unit("Rail"),
        PlacementDepth: { $i32: 1 },
        PlacementFileName: map,
        PlacementPrefabId: id("rail/prefab"),
        PreviousIds: [guid],
        Rotate: vector([0, 0, 0]),
        Translate: vector(target),
      };
    }),
  };
  let previous: number | null = null;
  const points = keys.map(({ camera, target }) => {
    const { angleH, angleV, distance } = railAngles(camera, target);
    const near: number = previous === null ? angleH : previous + wrapDegrees(angleH - previous + 180) - 180;
    previous = near;
    return { AngleH: f32(near), AngleV: f32(angleV), Distance: f32(distance) };
  });
  return {
    set: {
      [`${link}.ObjectName`]: RAIL_CAMERA_CLASS,
      [`${link}.ParameterClassName`]: RAIL_CAMERA_CLASS,
      [`${link}.UnitConfigName`]: RAIL_CAMERA_CLASS,
      [`${link}.UnitConfig.ParameterConfigName`]: RAIL_CAMERA_CLASS,
      [`${link}.Links.LookAtRail`]: [railObject],
    },
    cameraFrom: { [link]: { ...RAIL_CAMERA } },
    cameraSet: { [link]: { "Param.MaxStep": { $i32: rail.duration }, "Param.Poser.PointList": points } },
  };
}
