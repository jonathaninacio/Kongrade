/**
 * The catalogue's Camera (DESIGN.md, "Camera"): a place the player's view goes to while a script plays or after an NPC's
 * line, and the point it looks at. Both are placed by the author, each on its own: moving the camera leaves its point
 * where it is. It is never turned by itself (turning it moves its point) nor stretched.
 *
 * The camera shows nowhere in the game by itself: a script's Camera card or an NPC's "Shows a scene" dialogue uses it
 * (editor/viewer/scriptBlock.ts, npcDialogue.ts), and the export makes what the game needs (editor/viewer/modExport.ts).
 */

import type { ModDocument, ModPlacement, Vec3 } from "./modDocument.ts";

export const CAMERA_KEY = "builtin:Camera";
export const CAMERA_NAME = "Camera";
/** The longest name a Camera takes (as a region's and a block's). */
export const CAMERA_NAME_MAX = 60;

/** Where a camera stands and the point it looks at, in the mod's frame. */
export interface CameraAim {
  readonly camera: Vec3;
  readonly lookAt: Vec3;
}

/** What the move tool moves of a camera: the camera itself, or the point it looks at. */
export type AimPart = "camera" | "lookAt";

/** A new camera stands this far from what it looks at, this many degrees above it. */
const NEW_DISTANCE = 25;
const NEW_ANGLE = 15;
/** How near and how far a camera may stand from its point, in metres (core/bnzon/parseBnzon.ts has the same most). */
export const CAMERA_DISTANCE_LIMITS: readonly [number, number] = [1, 1000];
/** The steepest a camera may look, in degrees: right above its point, the game would not know which way is up. */
export const CAMERA_STEEPEST = 89;

export function isCamera(placement: Pick<ModPlacement, "assetKey">): boolean {
  return placement.assetKey === CAMERA_KEY;
}

/** The point at `distance` from `lookAt`, on the side `angleH` says (0: +Z, 90: +X), `angleV` degrees above it. */
export function cameraPlace(lookAt: Vec3, angles: { readonly angleH: number; readonly angleV: number }, distance: number): Vec3 {
  const h = (angles.angleH * Math.PI) / 180;
  const v = (angles.angleV * Math.PI) / 180;
  const flat = distance * Math.cos(v);
  return [lookAt[0] + flat * Math.sin(h), lookAt[1] + distance * Math.sin(v), lookAt[2] + flat * Math.cos(h)];
}

/** What the game's fixed camera is told: the inverse of `cameraPlace`, within its limits. */
export function cameraAngles({ camera, lookAt }: CameraAim): { readonly angleH: number; readonly angleV: number; readonly distance: number } {
  const [dx, dy, dz] = [camera[0] - lookAt[0], camera[1] - lookAt[1], camera[2] - lookAt[2]];
  const flat = Math.hypot(dx, dz);
  const [nearest, farthest] = CAMERA_DISTANCE_LIMITS;
  const angleV = (Math.atan2(dy, flat) * 180) / Math.PI;
  return {
    angleH: flat < 1e-6 ? 0 : (((Math.atan2(dx, dz) * 180) / Math.PI) + 360) % 360,
    angleV: Math.min(CAMERA_STEEPEST, Math.max(-CAMERA_STEEPEST, angleV)),
    distance: Math.min(farthest, Math.max(nearest, Math.hypot(flat, dy))),
  };
}

/** Where a Camera stands and looks (one saved without its point: a new camera's, in front of it). */
export function cameraAimOf(placement: Pick<ModPlacement, "position" | "lookAt">): CameraAim {
  const [x, y, z] = placement.position;
  return { camera: placement.position, lookAt: placement.lookAt ?? [x, y, z - NEW_DISTANCE] };
}

/** The document's Cameras, in their order. */
export function camerasOf(document: ModDocument): readonly ModPlacement[] {
  return document.placements.filter(isCamera);
}

/** The next Camera's name: "Camera", then "Camera 2"… (a script and a conversation choose one by its name). */
export function nextCameraName(document: ModDocument): string {
  const used = new Set(camerasOf(document).map((placement) => placement.label));
  let number = 1;
  const name = (): string => (number === 1 ? CAMERA_NAME : `${CAMERA_NAME} ${number}`);
  while (used.has(name())) {
    number++;
  }
  return name();
}

/** A new camera looking at `lookAt`, standing on the side `angleH` says of it. */
export function newCamera(document: ModDocument, lookAt: Vec3, angleH = 0): Omit<ModPlacement, "id" | "pinned"> {
  return { assetKey: CAMERA_KEY, label: nextCameraName(document), position: cameraPlace(lookAt, { angleH, angleV: NEW_ANGLE }, NEW_DISTANCE), rotation: [0, 0, 0], scale: [1, 1, 1], lookAt };
}

/** The document with a Camera standing and looking as `aim` says (by its id; anything else changes nothing). */
export function withCameraAim(document: ModDocument, id: string, aim: Partial<CameraAim>): ModDocument {
  return {
    ...document,
    placements: document.placements.map((placement) => {
      if (placement.id !== id || !isCamera(placement)) {
        return placement;
      }
      const { camera, lookAt } = { ...cameraAimOf(placement), ...aim };
      return { ...placement, position: camera, lookAt };
    }),
  };
}

/** The document with a Camera's name changed: `typed` trimmed, or its automatic name when `typed` is empty. */
export function withCameraName(document: ModDocument, id: string, typed: string): ModDocument {
  const name = typed.trim().slice(0, CAMERA_NAME_MAX);
  return {
    ...document,
    placements: document.placements.map((placement) => (placement.id !== id || !isCamera(placement) ? placement : { ...placement, label: name === "" ? nextCameraName(document) : name })),
  };
}

/** A Camera as it must be, whatever changed it: its point kept, never turned nor stretched (anything else is given back). */
export function uprightCamera<P extends ModPlacement>(placement: P): P {
  return isCamera(placement) ? { ...placement, rotation: [0, 0, 0], scale: [1, 1, 1], lookAt: cameraAimOf(placement).lookAt } : placement;
}

/** A camera turned where it stands, now looking along `looking`: its point at the same distance that way. */
export function turnedAim(aim: CameraAim, looking: Vec3): CameraAim {
  const length = Math.hypot(...looking);
  const { camera, lookAt } = aim;
  const distance = Math.hypot(lookAt[0] - camera[0], lookAt[1] - camera[1], lookAt[2] - camera[2]);
  if (length < 1e-9 || distance < 1e-9) {
    return aim;
  }
  const along = (axis: 0 | 1 | 2): number => camera[axis] + (looking[axis] / length) * distance;
  return { camera, lookAt: [along(0), along(1), along(2)] };
}

/** The point a Camera looks at, from a session file. */
export function readLookAt(value: unknown, where: string): Vec3 {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((axis) => typeof axis === "number" && Number.isFinite(axis) && Math.abs(axis) <= 100000)) {
    throw new Error(`${where} must be [x, y, z] (metres).`);
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}
