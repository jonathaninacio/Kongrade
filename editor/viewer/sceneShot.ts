/**
 * A camera shown for a while (DESIGN.md "Dialogue scene", "Camera card"): which Camera of the mod,
 * and when the view comes back to DK. The same setting whether a conversation shows it (editor/viewer/npcDialogue.ts,
 * "Shows a scene") or a script (editor/viewer/scriptBlock.ts); editor/viewer/scriptCamera.ts says which of the two holds
 * it. Plain data, without dependencies.
 */

/** When the view comes back: some seconds after the script has played to its end, or after a time whatever it plays. */
export const SCENE_BACKS = ["script", "time"] as const;
export type SceneBack = (typeof SCENE_BACKS)[number];

export interface SceneShot {
  /** The Camera's placement id; "" while none is chosen. */
  readonly camera: string;
  readonly back: SceneBack;
  /** "script": how many seconds after the script's end. Both are kept: changing `back` loses nothing. */
  readonly later: number;
  /** "time": how many seconds in all. */
  readonly time: number;
}

/** The shortest and the longest a camera is shown, in seconds (the patch's own limit: core/bnzon/parseBnzon.ts). */
export const SCENE_SECONDS_LIMITS: readonly [number, number] = [1, 60];
export const DEFAULT_SCENE_SHOT: SceneShot = { camera: "", back: "script", later: 3, time: 5 };

/** A number of seconds typed for a scene, within its limits (null: not a number). */
export function sceneSeconds(typed: number): number | null {
  const [low, high] = SCENE_SECONDS_LIMITS;
  return Number.isFinite(typed) ? Math.min(high, Math.max(low, Math.round(typed * 2) / 2)) : null;
}

/** How long a camera is shown, in seconds, for a script that takes `scriptSeconds` to play. */
export function onScreenSeconds(shot: SceneShot, scriptSeconds: number): number {
  const [low, high] = SCENE_SECONDS_LIMITS;
  return Math.min(high, Math.max(low, shot.back === "script" ? scriptSeconds + shot.later : shot.time));
}

/** A scene's camera from parsed JSON (a session file, the AI); throws with the faulty field's path. */
export function readSceneShot(value: unknown, where: string): SceneShot {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} must be an object { "camera", "back", "later", "time" }.`);
  }
  const { camera, back, later, time } = value as Record<string, unknown>;
  if (typeof camera !== "string" || camera.length > 64) {
    throw new Error(`${where}.camera must be a Camera's id (at most 64 characters).`);
  }
  const chosen = SCENE_BACKS.find((candidate) => candidate === back);
  if (chosen === undefined) {
    throw new Error(`${where}.back must be one of ${SCENE_BACKS.join(", ")}.`);
  }
  const [low, high] = SCENE_SECONDS_LIMITS;
  const seconds = (typed: unknown, name: string): number => {
    if (typeof typed !== "number" || !Number.isFinite(typed) || typed < low || typed > high) {
      throw new Error(`${where}.${name} must be a number of seconds from ${low} to ${high}.`);
    }
    return typed;
  };
  return { camera, back: chosen, later: seconds(later, "later"), time: seconds(time, "time") };
}
