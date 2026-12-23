/**
 * A move of the editor (move, turn, stretch) as the window sends it to be saved: one axis of an element's Translate,
 * Rotate or Scale. Plain data, without dependencies, shared by the window and the main process (transformEdits.ts
 * writes them into a creation).
 */

export const TRANSFORM_FIELDS = ["Translate", "Rotate", "Scale"] as const;
export type TransformField = (typeof TRANSFORM_FIELDS)[number];
export const AXES = ["X", "Y", "Z"] as const;
export type Axis = (typeof AXES)[number];

/** One axis of an element moved in the editor. */
export interface TransformEdit {
  readonly map: string;
  readonly scenario: number;
  readonly list: string;
  readonly objectId: string;
  readonly field: TransformField;
  readonly axis: Axis;
  /** The value in the scene the editor opened (the game's, or the creation's). */
  readonly expected: number;
  readonly value: number;
}
