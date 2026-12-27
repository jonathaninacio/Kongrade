/**
 * A scene: a Camera of the mod that the player sees for a moment. A script shows it, or the dialogue of a character
 * (editor/viewer/scripts/sceneOfScript.ts).
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, numberIn, oneOf, textUpTo } from "../../../../core/formats/jsonReaders.ts";
import { ID_MAX } from "../../document/read/commonReaders.ts";
import { numberWithin } from "../blockSizes.ts";

/**
 * When the player sees his character again. "script": some seconds after the end of the script. "time": after some
 * seconds.
 */
export const SCENE_BACKS = ["script", "time"] as const;
export type SceneBack = (typeof SCENE_BACKS)[number];

/** `later` and `time` are both kept, so the user can change `back` and find his number again. */
export type SceneShot = {
  /** The id of the Camera. Empty while none is chosen. */
  readonly camera: string;
  readonly back: SceneBack;
  /** How many seconds after the end of the script, when `back` is "script". */
  readonly later: number;
  /** How many seconds in all, when `back` is "time". */
  readonly time: number;
};

/** The shortest and the longest scene, in seconds. A patch has the same limits. */
export const SCENE_SECONDS_LIMITS = [1, 60] as const;
export const DEFAULT_SCENE_SHOT: SceneShot = { camera: "", back: "script", later: 3, time: 5 };

/**
 * A number of seconds that the user typed, inside the limits. It is rounded to half a second. Null: it is not a number.
 */
export function sceneSeconds(typed: number): number | null {
  return Number.isFinite(typed) ? numberWithin(Math.round(typed * 2) / 2, SCENE_SECONDS_LIMITS) : null;
}

/** How long the player sees the scene, in seconds. `scriptSeconds` is how long the script takes. */
export function onScreenSeconds({ back, later, time }: SceneShot, scriptSeconds: number): number {
  return numberWithin(back === "script" ? scriptSeconds + later : time, SCENE_SECONDS_LIMITS);
}

export function readSceneShot(value: JsonValue | undefined, where: string): SceneShot {
  const { read } = fieldsOf(value, where, 'an object { "camera", "back", "later", "time" }');
  return {
    camera: read("camera", textUpTo(ID_MAX)),
    back: read("back", oneOf(SCENE_BACKS)),
    later: read("later", numberIn(SCENE_SECONDS_LIMITS)),
    time: read("time", numberIn(SCENE_SECONDS_LIMITS)),
  };
}
