/**
 * What the editor shows of an NPC's pose (made by editor/viewer/npcPose.ts, drawn by editor/renderer/npcPosePicture.ts).
 * Types only, so that the window's code can use them without taking in the readers of the game's files.
 */

export interface NpcPoseBone {
  readonly name: string;
  /** The parent's place in the list, or -1. */
  readonly parent: number;
  /** Where the bone is, in metres, in the NPC's own frame (Y up, its feet near 0). */
  readonly position: readonly [number, number, number];
}

export interface NpcPoseData {
  readonly actor: string;
  /** The model whose skeleton this is, or null. */
  readonly model: string | null;
  /** The animation files read ("Model/….anim.bfres.zs"). */
  readonly animationFiles: readonly string[];
  /** The row's "WaitAnim", as asked. */
  readonly waitAnim: number | null;
  /** The game's list of waits for this NPC (a "WaitAnim" is a place in it), or null when none fits. */
  readonly waitList: readonly string[] | null;
  /** The command the game's list gives for it (for example "WaitTalk"), or null. */
  readonly waitCommand: string | null;
  /** The skeletal animations that command leads to, in its graph's order. */
  readonly waitAnimations: readonly string[];
  /** Every skeletal animation of the files, sorted. */
  readonly animations: readonly string[];
  /** The animation shown, or null (the skeleton at rest). */
  readonly shown: string | null;
  readonly frameCount: number | null;
  /** The bones at the animation's first frame. */
  readonly bones: readonly NpcPoseBone[];
  /**
   * The bones' positions over the animation: `sampleCount` samples, evenly spread over its frames (one per frame up to
   * a limit), each the x, y, z of every bone in order.
   */
  readonly motion: Float32Array;
  readonly sampleCount: number;
  /** The frames between two samples (1, or more for a long animation). */
  readonly framesPerSample: number;
  /** Why something is missing (no model, no animations, no list…), or null. */
  readonly note: string | null;
}
