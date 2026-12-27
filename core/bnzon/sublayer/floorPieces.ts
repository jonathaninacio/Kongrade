/**
 * What makes a sublayer a floor of its level: its floor area, its map, its line in the list of bananas, and its intro.
 *
 * The game must find all of them. Without its line in the list of bananas, a floor with a map stops the game while it
 * loads. Without an intro, its floor area does nothing, and DK stays on the floor above for the game.
 */

import { dataNumber } from "../../formats/numbers.ts";
import { AREA_METRES } from "../../geometry/areaUnit.ts";
import { type Vector3, vectorFrom } from "../../geometry/vector3.ts";
import type { FieldChange } from "../bnzonTypes.ts";
import type { PatchEnvEffect, PatchEnvironment } from "../moodTypes.ts";
import type { BnzonPatch, PatchFloorBox, PatchFloorBoxes } from "../patchTypes.ts";
import { encodeFields } from "../taggedValue.ts";
import { TUNNEL_RECIPE_STAGE } from "../tunnels/exitTunnel.ts";
import { turnPoint } from "../turnAround.ts";
import { copyOfGameObject, type GameObject } from "../writtenCopies.ts";
import type { WrittenCopyObject, WrittenOperation, WrittenUseEnvironmentProfile } from "../writtenOperations.ts";
import { writtenBoolean, type WrittenFields, writtenFloat, writtenInteger, writtenPoint } from "../writtenValues.ts";
import { RHINODROME_FLOOR } from "./floorAbove.ts";
import { RAIL_CAMERA_PACK, type RailCameras, railCamerasOf } from "./introRail.ts";
import { boxCopy, destinationIn, mapOf, type NewFloor, placed } from "./placing.ts";

/**
 * The floor area of the Rhinodrome. DK is on a floor while he is in its area, with its music and its mood. A copy only
 * changes its rank ("FloorIdx") and its priority, which must be above the floors before it.
 */
const FLOOR_AREA: GameObject = { map: TUNNEL_RECIPE_STAGE, list: "AreaList", id: "2894db77-705e-41d2-9e8c-1207c175bf2c" };
/** The area around the map of a floor. A copy changes the number of that floor ("Floor"). */
const MAP_BORDER: GameObject = { map: TUNNEL_RECIPE_STAGE, list: "AreaList", id: "1a891d73-f40b-4b7e-9611-ef89e65d0098" };

/** Where the game lists the floors of the level and their bananas. */
const BANANA_LIST = { file: "BananamondInfoList.alsarc.zs", member: "Race.ss__BananamondInfoList.bgyml", list: "Bananamond" } as const;

/**
 * The file with the moods of the Rhinodrome. The mood of a sublayer is added to it, under the name of its floor.
 *
 * The mood "LevelStart" of this file looks unused, but it is not: the game shows it in the first shot of the level.
 */
const LEVEL_ENVIRONMENT = "RaceLevel";

/**
 * The intro of a floor, and the ground that starts it when DK lands. The Rhinodrome has none, so both come from the
 * second floor of the Lagoon. `at` is their place there: the copies keep the same distance between them.
 *
 * Two of their links lead to things that only the Lagoon has: the writer of its mission, and a saved switch. That
 * switch would never be on in a mod, and the intro would never play.
 */
const FLOOR_INTRO = {
  map: "LakeLevelStage",
  list: "ObjectList",
  id: "e0792da8-d848-45cd-a44e-1f39fcff5a86",
  remove: ["Links.MissionOpenWriter"],
  at: [-10, -223.068, 12.5],
} as const;
const FLOOR_LANDING = {
  map: "LakeLevelStage",
  list: "AreaList",
  id: "753575fe-04a6-43c1-8899-325f7c99f15e",
  remove: ["Links.SwitchSaveAppear"],
  at: [0, -253, 12.5],
} as const;
const INTRO_PACK = "Pack/Actor/FloorIntroCamera.pack";

/** What a sublayer's patch says of its floor. */
export type FloorSettings = Pick<
  BnzonPatch,
  "idNamespace" | "introCamera" | "introCameraSet" | "introSet" | "introPreload" | "introRail" | "returnCamera" | "returnRail" | "environment" | "envEffect"
>;

/** The cube of these sublayers goes past the farther tunnel by this much, in metres. */
const CUBE_MARGIN = 100;
/** The smallest stretch of this cube. */
const SMALLEST_CUBE = 30;

/**
 * The boxes of a sublayer whose patch gives none. Such patches were made before the boxes could be set by hand.
 *
 * The floor area and the map are the same cube, around the two tunnels. The landing is under the arrival, at the height
 * of the exit.
 */
export function defaultFloorBoxes(exit: Vector3): PatchFloorBoxes {
  const farthest = Math.max(...exit.map(Math.abs));
  const side = Math.max(SMALLEST_CUBE, dataNumber((farthest + CUBE_MARGIN) / AREA_METRES));
  const cube: PatchFloorBox = { position: vectorFrom((axis) => dataNumber(exit[axis] / 2)), scale: [side, side, side] };
  return { mapBorder: cube, floorArea: cube, landing: { position: [0, exit[1], 0], scale: [6, 2, 6] } };
}

/** The operations that make the sublayer a floor of its level. */
export function floorOperations(boxes: PatchFloorBoxes, settings: FloorSettings, floor: NewFloor): WrittenOperation[] {
  const rails = railCamerasOf({ landing: settings.introRail, return: settings.returnRail ?? settings.introRail }, floor, settings.idNamespace);
  return [
    boxCopy(FLOOR_AREA, floor, "floor-area", boxes.floorArea, floorAreaFields(settings, floor)),
    ...envEffectOperations(settings.envEffect, floor),
    ...(settings.environment === undefined ? [] : [moodOperation(settings.environment, floor)]),
    boxCopy(MAP_BORDER, floor, "map-border", boxes.mapBorder, { comment: `MOD: map of floor ${floor.number}`, Floor: writtenInteger(floor.number) }),
    {
      operation: "appendDataEntry",
      ...BANANA_LIST,
      copyWhere: { InfoType: "Floor", FloorNum: writtenInteger(RHINODROME_FLOOR) },
      set: { FloorNum: writtenInteger(floor.number) },
    },
    introCopy(boxes.landing, settings, rails, floor),
    // The switch of the landing is the one of the intro. The patcher makes its link point to the copy just above.
    boxCopy(FLOOR_LANDING, floor, "landing", boxes.landing, { comment: `MOD: landing on floor ${floor.number} (plays its intro)` }),
    {
      operation: "addPreloadEntries",
      ...mapOf(floor),
      entries: [INTRO_PACK, ...(rails === null ? [] : [RAIL_CAMERA_PACK]), ...(settings.introPreload ?? [])],
    },
  ];
}

/** The name of the mood that is added for a floor. */
const moodNameOf = (floor: NewFloor): string => `KgFloor${floor.number}`;

function floorAreaFields({ environment, envEffect }: FloorSettings, floor: NewFloor): WrittenFields {
  return {
    comment: `MOD: floor ${floor.number} (the level's own floor area, its index ${floor.index})`,
    FloorIdx: writtenInteger(floor.index),
    Priority: writtenInteger(floor.index),
    GraphicsEnvName: environment === undefined ? undefined : moodNameOf(floor),
    IsForbiddenEnvEffect: envEffect === "none" ? writtenBoolean(true) : undefined,
    EnvEffectObjId: envEffect === "none" ? undefined : envEffect,
  };
}

/** The level must load the ambient effect of a floor. "none" takes away the one of the level, so it loads nothing. */
function envEffectOperations(effect: PatchEnvEffect | undefined, floor: NewFloor): WrittenOperation[] {
  return effect === undefined || effect === "none" ? [] : [{ operation: "useEnvEffect", map: floor.map, effect }];
}

function moodOperation(mood: PatchEnvironment, floor: NewFloor): WrittenUseEnvironmentProfile {
  return {
    operation: "useEnvironmentProfile",
    environment: LEVEL_ENVIRONMENT,
    name: moodNameOf(floor),
    fromEnvironment: mood.from,
    profile: mood.profile,
    kinds: mood.kinds,
    settings: mood.settings,
    noGlow: mood.noGlow,
    levelGrading: mood.levelGrading,
  };
}

/** The intro of the floor, at the same distance from the landing as in the Lagoon. */
function introCopy(landingBox: PatchFloorBox, settings: FloorSettings, rails: RailCameras | null, floor: NewFloor): WrittenCopyObject {
  const { turn } = floor.placing;
  const landing = placed(landingBox.position, floor.placing);
  const place = turnPoint(vectorFrom((axis) => landing[axis] + FLOOR_INTRO.at[axis] - FLOOR_LANDING.at[axis]), landing, turn);
  // `turnY` turns the copy, then the objects held in its links. So a point is given as it is before that turn.
  const focus = (point: Vector3 | undefined): WrittenFields | undefined => {
    if (point === undefined) {
      return undefined;
    }
    const [x, y, z] = turnPoint(placed(point, floor.placing), place, -turn);
    return { X: writtenFloat(x), Y: writtenFloat(y), Z: writtenFloat(z) };
  };
  return {
    ...copyOfGameObject(FLOOR_INTRO, destinationIn(floor), "sublayer/floor-intro", writtenPoint(place), {
      comment: `MOD: intro of floor ${floor.number}`,
      "Links.FloorIntroCamera.0.Translate": focus(settings.introCamera),
      "Links.LevelIntroCamera.0.Translate": focus(settings.returnCamera ?? settings.introCamera),
      ...rails?.set,
      // The patch's own changes come last, so that they win.
      ...writtenChanges(settings.introSet ?? []),
    }),
    cameraSet: cameraSetOf(settings, rails),
    cameraFrom: rails?.cameraFrom,
    turnY: turn,
  };
}

function cameraSetOf({ introCameraSet }: FloorSettings, rails: RailCameras | null): Readonly<Record<string, WrittenFields>> | undefined {
  if (introCameraSet === undefined && rails === null) {
    return undefined;
  }
  const given = Object.fromEntries([...(introCameraSet ?? [])].map(([link, changes]) => [link, writtenChanges(changes)]));
  return { ...given, ...rails?.cameraSet };
}

/** Changes read from a patch, written again as they were. */
function writtenChanges(changes: readonly FieldChange[]): WrittenFields {
  return encodeFields(changes.map(({ field, value }) => [field.join("."), value]));
}
