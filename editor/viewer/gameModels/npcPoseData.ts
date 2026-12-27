/**
 * The skeleton of a character during an animation, as the window receives it. These are plain data, so they can go from
 * the main program to the window.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";

export interface NpcPoseBone {
  readonly name: string;
  /** The place of its parent in the list of the bones. It is -1 when it has none. */
  readonly parent: number;
  /** In metres. The feet of the character are near 0, and Y goes up. */
  readonly position: Vector3;
}

export interface NpcPoseData {
  readonly actor: string;
  /** The name of its 3D model. Null: it has none. */
  readonly model: string | null;
  /** The files of the game where its animations are. */
  readonly animationFiles: readonly string[];
  /** What the map says that the character does while it waits: a place in `waitList`. */
  readonly waitAnim: number | null;
  /** What this kind of character can do while it waits (`core/game/npcWaitLists.ts`). Null: it is not known. */
  readonly waitList: readonly string[] | null;
  /** What it does, such as "WaitTalk". Null: it is not known. */
  readonly waitCommand: string | null;
  /** The animations that the game plays for `waitCommand`. */
  readonly waitAnimations: readonly string[];
  /** The names of all the animations that it can have, in alphabetical order. */
  readonly animations: readonly string[];
  /** The animation that is shown. Null: the skeleton is at rest. */
  readonly shown: string | null;
  readonly frameCount: number | null;
  /** The bones at the start of the animation. */
  readonly bones: readonly NpcPoseBone[];
  /**
   * Where the bones go during the animation. For each step of the animation, it has three numbers for each bone, in the
   * order of `bones`.
   */
  readonly motion: Float32Array;
  /** The number of steps in `motion`. */
  readonly sampleCount: number;
  /** The number of frames between two steps. It is 1, or more for a long animation. */
  readonly framesPerSample: number;
  /** What could not be found, in words. Null: all of it was found. */
  readonly note: string | null;
}
