/**
 * The two cameras that move: the intro camera and the return camera of a sublayer.
 *
 * The game shows the intro camera when the player lands in the sublayer for the first time, and the return camera when
 * a save starts again there. Each one goes from a start view to an end view. In a view, the camera has a place, and
 * looks at a target. Both are given from the place of the element, so the views move with it.
 */

import { type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, SublayerDocument } from "../../document/modDocument.ts";
import { withPinnedPlacement, withPlacementChanged } from "../../document/placementList.ts";
import { INTRO_CAMERA_KEY, INTRO_CAMERA_LABEL, RETURN_CAMERA_KEY, RETURN_CAMERA_LABEL } from "../blockKeys.ts";
import { floorBoxOf } from "../sublayer/floorBoxes.ts";
import { cameraPlace } from "./cameraAngles.ts";

export interface IntroKey {
  readonly camera: Vector3;
  readonly target: Vector3;
}

export interface IntroCameras {
  readonly start: IntroKey;
  readonly end: IntroKey;
  /** How long the camera moves, in steps of the game. There are 60 steps in a second. */
  readonly duration: number;
}

/** What the user can change: the place of the element, its start view or its end view. */
export type IntroPart = "point" | "start" | "end";

/** The game puts its intro camera this far above the place where the player lands, in metres. */
const ABOVE_LANDING = 34.2;

/** How much the camera sees from top to bottom, in degrees. This was measured in the game. */
export const INTRO_CAMERA_FOVY = 45;

/** The shortest and the longest duration, in steps of the game. */
export const INTRO_DURATION_LIMITS = [30, 3600] as const;

/** What the game does itself: the camera goes from 25 m to 32 m away, and looks a little down. */
export const DEFAULT_INTRO_CAMERAS: IntroCameras = {
  start: { camera: cameraPlace([0, 0, 0], { angleH: 0, angleV: 20 }, 25), target: [0, 0, 0] },
  end: { camera: cameraPlace([0, 0, 0], { angleH: 0, angleV: 20 }, 32), target: [0, 0, 0] },
  duration: 472,
};

export function isIntroCamera({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === INTRO_CAMERA_KEY;
}

export function isReturnCamera({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === RETURN_CAMERA_KEY;
}

export function isMovingCamera(placement: Pick<ModPlacement, "assetKey">): boolean {
  return isIntroCamera(placement) || isReturnCamera(placement);
}

/** True for a return camera that shows the same thing as the intro camera. It then has no views of its own. */
export function showsIntroView(placement: Pick<ModPlacement, "assetKey" | "sameAsIntro">): boolean {
  return isReturnCamera(placement) && placement.sameAsIntro === true;
}

export function introCamerasOf({ introCameras = DEFAULT_INTRO_CAMERAS }: Pick<ModPlacement, "introCameras">): IntroCameras {
  return introCameras;
}

/** The sublayer with its intro camera, above the landing. When it has one already, nothing changes. */
export function withIntroCamera(document: SublayerDocument): SublayerDocument {
  if (document.placements.some(isIntroCamera)) {
    return document;
  }
  const { arrival, exit, placements } = document;
  const landing = placements.find((placement) => floorBoxOf(placement) === "landing")?.position;
  const [x, y, z] = landing ?? [arrival.position[0], exit.position[1], arrival.position[2]];
  return withPinnedPlacement(document, {
    assetKey: INTRO_CAMERA_KEY,
    label: INTRO_CAMERA_LABEL,
    position: [x, y + ABOVE_LANDING, z],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
}

/**
 * The sublayer with its return camera, which first shows the same thing as the intro camera. When it has one already,
 * nothing changes.
 */
export function withReturnCamera(document: SublayerDocument): SublayerDocument {
  if (document.placements.some(isReturnCamera)) {
    return document;
  }
  const { position } = document.placements.find(isIntroCamera) ?? document.arrival;
  return withPinnedPlacement(document, {
    assetKey: RETURN_CAMERA_KEY,
    label: RETURN_CAMERA_LABEL,
    position,
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    sameAsIntro: true,
  });
}

/**
 * The mod where a return camera shows the same thing as the intro camera, or has its own views. It then gets its old
 * views again. When it never had any, it starts with a copy of the ones of the intro camera.
 */
export function withReturnCameraSame<Mod extends ModDocument>(document: Mod, id: string, isSame: boolean): Mod {
  const intro = document.placements.find(isIntroCamera);
  return withPlacementChanged(document, id, (placement) => {
    if (!isReturnCamera(placement)) {
      return placement;
    }
    if (isSame) {
      return { ...placement, sameAsIntro: true };
    }
    const views = placement.introCameras !== undefined || intro === undefined
      ? placement
      : { ...placement, position: intro.position, introCameras: intro.introCameras };
    return { ...views, sameAsIntro: undefined };
  });
}

/** The mod with new views for one of its cameras. The usual views are not kept in the mod. */
export function withIntroCameras<Mod extends ModDocument>(document: Mod, id: string, cameras: IntroCameras): Mod {
  const introCameras = areSameCameras(cameras, DEFAULT_INTRO_CAMERAS) ? undefined : cameras;
  return withPlacementChanged(document, id, (placement) => (isMovingCamera(placement) ? { ...placement, introCameras } : placement));
}

function areSameCameras(first: IntroCameras, second: IntroCameras): boolean {
  const isSameView = (part: "start" | "end"): boolean =>
    isSamePlace(first[part].camera, second[part].camera) && isSamePlace(first[part].target, second[part].target);
  return first.duration === second.duration && isSameView("start") && isSameView("end");
}

/** The largest error of a calculation, in metres. */
const CALCULATION_ERROR = 1e-9;

/** Two places are the same when only the errors of the calculations are between them. */
function isSamePlace(first: Vector3, second: Vector3): boolean {
  return vectorFrom((axis) => Math.abs(first[axis] - second[axis])).every((distance) => distance < CALCULATION_ERROR);
}
