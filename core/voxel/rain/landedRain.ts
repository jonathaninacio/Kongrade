/**
 * A rain that has landed on a piece, just before it changes the piece.
 */

import type { VoxelCells } from "../../formats/vgeob.ts";
import type { Landing } from "./rainDrops.ts";
import type { RainfallPaint } from "./rainfallAreas.ts";
import type { MaterialCells, RainGround } from "./rainGround.ts";

export interface LandedRain {
  readonly rain: RainfallPaint;
  readonly ground: RainGround;
  /** What the piece is made of before the rain. */
  readonly cellsByMaterial: MaterialCells;
  /** The cells that the rain changes. */
  readonly target: VoxelCells;
  readonly landings: readonly Landing[];
  /** The steepest ground that the rain changes, in degrees. */
  readonly slopeLimit: number;
}

/** What a rain does to a piece: it gives what the piece is made of after the rain. */
export type RainEffect = (landed: LandedRain) => MaterialCells;
