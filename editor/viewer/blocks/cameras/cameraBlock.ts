/**
 * The Camera block: a camera of the mod, and the point that it looks at. The user places each of them.
 *
 * A Camera shows nothing by itself. A script or the dialogue of a character shows it (`cameras/sceneShot.ts`), and the
 * export makes what the game needs. A Camera is never turned nor stretched: it turns when its point moves.
 */

import { stepBetween, type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../../document/modDocument.ts";
import { withPlacementChanged } from "../../document/placementList.ts";
import { type CameraAim, cameraPlace } from "./cameraAngles.ts";

export const CAMERA_KEY = "builtin:Camera";
export const CAMERA_NAME = "Camera";
/** The longest name of a Camera. */
export const CAMERA_NAME_MAX = 60;

/** A part of a camera that the user can move. */
export type AimPart = "camera" | "lookAt";

/** A new Camera is this far from its point, in metres, and this high above it, in degrees. */
const NEW_DISTANCE = 25;
const NEW_ANGLE = 15;
/** A shorter distance has no direction, in metres. */
const NO_DISTANCE = 1e-9;

export function isCamera({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === CAMERA_KEY;
}

export function camerasOf({ placements }: ModDocument): readonly ModPlacement[] {
  return placements.filter(isCamera);
}

/** Without a point, a Camera looks in front of it. */
export function cameraAimOf({ position, lookAt }: Pick<ModPlacement, "position" | "lookAt">): CameraAim {
  const [x, y, z] = position;
  return { camera: position, lookAt: lookAt ?? [x, y, z - NEW_DISTANCE] };
}

/** A Camera that looks at a point. `angleH` says on which side of the point it is (`cameraAngles.ts`). */
export function newCamera(document: ModDocument, lookAt: Vector3, angleH = 0): NewPlacement {
  return {
    assetKey: CAMERA_KEY,
    label: freeCameraName(document),
    position: cameraPlace(lookAt, { angleH, angleV: NEW_ANGLE }, NEW_DISTANCE),
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    lookAt,
  };
}

/** A name that no Camera has: "Camera", then "Camera 2". The user chooses a Camera by its name in a script. */
function freeCameraName(document: ModDocument): string {
  const taken = new Set(camerasOf(document).map(({ label }) => label));
  let name = CAMERA_NAME;
  for (let number = 2; taken.has(name); number++) {
    name = `${CAMERA_NAME} ${number}`;
  }
  return name;
}

/** An empty name gives the Camera a free one. */
export function withCameraName(document: ModDocument, id: string, typed: string): ModDocument {
  const label = typed.trim().slice(0, CAMERA_NAME_MAX) || freeCameraName(document);
  return withPlacementChanged(document, id, (placement) => (isCamera(placement) ? { ...placement, label } : placement));
}

/** The mod with a Camera or its point moved. The other one stays where it is. */
export function withCameraAim(document: ModDocument, id: string, change: Partial<CameraAim>): ModDocument {
  return withPlacementChanged(document, id, (placement) => {
    if (!isCamera(placement)) {
      return placement;
    }
    const { camera, lookAt } = { ...cameraAimOf(placement), ...change };
    return { ...placement, position: camera, lookAt };
  });
}

/** A Camera is never turned nor stretched, and always has a point. Any other element comes back as it is. */
export function uprightCamera(placement: ModPlacement): ModPlacement {
  return isCamera(placement) ? { ...placement, rotation: [0, 0, 0], scale: [1, 1, 1], lookAt: cameraAimOf(placement).lookAt } : placement;
}

/** The camera at the same place, but looking in this direction. Its point stays at the same distance. */
export function turnedAim(aim: CameraAim, direction: Vector3): CameraAim {
  const { camera, lookAt } = aim;
  const length = Math.hypot(...direction);
  const distance = Math.hypot(...stepBetween(camera, lookAt));
  return length < NO_DISTANCE || distance < NO_DISTANCE ? aim : { camera, lookAt: vectorFrom((axis) => camera[axis] + (direction[axis] / length) * distance) };
}
