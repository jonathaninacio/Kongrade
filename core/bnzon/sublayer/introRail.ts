/**
 * The rail that the camera of a sublayer's intro follows.
 *
 * The intro of a floor is a camera of the game that turns around a point. This file changes it into the game's camera
 * that follows a rail: it goes from one view to the next, and each view has a place and a point to look at.
 */

import { DEGREES } from "../../geometry/angles.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { computeUuid5, URL_NAMESPACE } from "../../identity/uuid5.ts";
import type { IntroRail } from "../patchTypes.ts";
import { wrapDegrees } from "../turnAround.ts";
import type { NamedObject } from "../writtenOperations.ts";
import { writtenBoolean, type WrittenFields, writtenFloat, writtenInteger } from "../writtenValues.ts";
import { type NewFloor, placed } from "./placing.ts";

/**
 * The two cameras of a floor's intro. The game plays the first one when DK lands. It plays the second one when a save
 * starts again at the checkpoint of the floor.
 *
 * `seed` names the objects of their rails: the two rails must not share an Id.
 */
const INTRO_CAMERAS = [
  { link: "Links.FloorIntroCamera.0", seed: "intro-rail", moment: "landing" },
  { link: "Links.LevelIntroCamera.0", seed: "return-rail", moment: "return" },
] as const;

/** The only rail camera of the game. The cameras of an intro take its settings (`cameraFrom`). */
const RAIL_CAMERA: NamedObject = { map: "MeltLevelStage", objectId: "8719cc9e-4cec-4ce8-82f1-89aecff38a13" };
const RAIL_CAMERA_CLASS = "KeyMoveCameraRailMove";
/** The file that a map must load for a rail camera. */
export const RAIL_CAMERA_PACK = `Pack/Actor/${RAIL_CAMERA_CLASS}.pack`;

const RAIL_NAME = "MOD intro rail";
/** The fields that say what a rail is, for the game. */
const RAIL_UNIT: WrittenFields = {
  ObjectName: "Rail",
  ParameterClassName: "Rail",
  UnitConfig: { DisplayName: "Rail", ParameterConfigName: "Rail" },
  UnitConfigName: "Rail",
};

/** The rail of each camera of an intro. Without a rail, a camera keeps turning around its point. */
export interface IntroRails {
  readonly landing: IntroRail | undefined;
  readonly return: IntroRail | undefined;
}

/** What makes rail cameras of the cameras of an intro, for the "copyObject" that copies the intro. */
export interface RailCameras {
  /** The fields of the copy. */
  readonly set: WrittenFields;
  /** The settings of its cameras. */
  readonly cameraSet: Readonly<Record<string, WrittenFields>>;
  /** The camera of the game that each of its cameras takes its settings from. */
  readonly cameraFrom: Readonly<Record<string, NamedObject>>;
}

/** The view of a rail camera at one point of its rail, as the game keeps it: two angles in degrees, and a distance. */
interface RailView {
  readonly angleH: number;
  readonly angleV: number;
  readonly distance: number;
}

/** Makes rail cameras of the intro's cameras that have a rail. Null when none has one. */
export function railCamerasOf(rails: IntroRails, floor: NewFloor, idNamespace: string): RailCameras | null {
  const onRails = INTRO_CAMERAS.flatMap(({ link, seed, moment }) => {
    const rail = rails[moment];
    return rail === undefined ? [] : [{ link, seed, rail: railInMap(rail, floor) }];
  });
  if (onRails.length === 0) {
    return null;
  }
  const byLink = <T>(valueOf: (camera: (typeof onRails)[number]) => T) => Object.fromEntries(onRails.map((camera) => [camera.link, valueOf(camera)]));
  return {
    set: onRails.reduce<WrittenFields>((set, { link, seed, rail }) => ({ ...set, ...railCameraFields(link, railObject(seed, rail, floor, idNamespace)) }), {}),
    cameraSet: byLink(({ rail }) => ({ "Param.MaxStep": writtenInteger(rail.duration), "Param.Poser.PointList": writtenViews(rail) })),
    cameraFrom: byLink(() => RAIL_CAMERA),
  };
}

function railInMap(rail: IntroRail, { placing }: NewFloor): IntroRail {
  return { ...rail, keys: rail.keys.map((key) => ({ camera: placed(key.camera, placing), target: placed(key.target, placing) })) };
}

/** The fields that change the class of the camera held in `link`, and give it its rail. */
function railCameraFields(link: string, rail: WrittenFields): WrittenFields {
  return {
    [`${link}.ObjectName`]: RAIL_CAMERA_CLASS,
    [`${link}.ParameterClassName`]: RAIL_CAMERA_CLASS,
    [`${link}.UnitConfigName`]: RAIL_CAMERA_CLASS,
    [`${link}.UnitConfig.ParameterConfigName`]: RAIL_CAMERA_CLASS,
    [`${link}.Links.LookAtRail`]: [rail],
  };
}

/**
 * The rail, as an object of the game. It goes through the points that the camera looks at.
 *
 * The points of a rail are places of the map. The patcher does not turn them with the copy, because they hold no link.
 */
function railObject(railSeed: string, rail: IntroRail, floor: NewFloor, idNamespace: string): WrittenFields {
  const namespace = computeUuid5(URL_NAMESPACE, idNamespace);
  const idOf = (seed: string): string => computeUuid5(namespace, `sublayer/floor-${floor.number}/${railSeed}/${seed}`);
  /** What the rail and its points have in common. */
  const commonFields = (seed: string): WrittenFields => {
    const guid = idOf(`${seed}/guid`);
    return {
      DisplayName: RAIL_NAME,
      Guid: guid,
      Id: idOf(seed),
      ...RAIL_UNIT,
      PlacementDepth: writtenInteger(1),
      PlacementFileName: floor.map,
      PlacementPrefabId: idOf("rail/prefab"),
      PreviousIds: [guid],
    };
  };
  return {
    ...commonFields("rail"),
    IsClosed: writtenBoolean(false),
    RailPoints: rail.keys.map(({ target }, index) => ({
      ...commonFields(`point-${index}`),
      ControlPoints: [floats(target), floats(target)],
      Rotate: floats([0, 0, 0]),
      Translate: floats(target),
    })),
  };
}

function floats([x, y, z]: Vector3): WrittenFields {
  return { X: writtenFloat(x), Y: writtenFloat(y), Z: writtenFloat(z) };
}

/** The view of the camera at each point of its rail. */
function writtenViews(rail: IntroRail): WrittenFields[] {
  let previousTurn: number | null = null;
  return rail.keys.map(({ camera, target }) => {
    const view = viewFrom(camera, target);
    const angleH: number = previousTurn === null ? view.angleH : nearestTurn(view.angleH, previousTurn);
    previousTurn = angleH;
    return { AngleH: writtenFloat(angleH), AngleV: writtenFloat(view.angleV), Distance: writtenFloat(view.distance) };
  });
}

/** The same angle, written within half a turn of `previous`: the camera then turns the short way. */
function nearestTurn(angle: number, previous: number): number {
  return previous + wrapDegrees(angle - previous + 180) - 180;
}

/** A camera nearer than this to its target, in metres, has no angle. */
const SHORTEST_VIEW = 1e-6;

/** The view of a camera at `camera` that looks at `target`. */
function viewFrom(camera: Vector3, target: Vector3): RailView {
  const [dx, dy, dz] = [camera[0] - target[0], camera[1] - target[1], camera[2] - target[2]];
  const distance = Math.hypot(dx, dy, dz);
  return {
    angleH: Math.atan2(dx, dz) / DEGREES,
    angleV: distance < SHORTEST_VIEW ? 0 : Math.asin(dy / distance) / DEGREES,
    distance,
  };
}
