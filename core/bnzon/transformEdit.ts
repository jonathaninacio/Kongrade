/**
 * A change of the place, the turn or the size of an element, along one axis. The window of the editor sends these
 * changes to the main process, and transformEdits.ts writes them into the text of the mod.
 * The window reads this file, so it imports nothing.
 */

export const TRANSFORM_FIELDS = ["Translate", "Rotate", "Scale"] as const;
export type TransformField = (typeof TRANSFORM_FIELDS)[number];
export const AXES = ["X", "Y", "Z"] as const;
export type Axis = (typeof AXES)[number];

export interface TransformEdit {
  readonly map: string;
  readonly scenario: number;
  readonly list: string;
  readonly objectId: string;
  readonly field: TransformField;
  readonly axis: Axis;
  /** The value when the editor opened the map: the one of the game, or the one of the mod. */
  readonly expected: number;
  readonly value: number;
}
