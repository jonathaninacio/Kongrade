/**
 * The blocks that an author builds with in Kongrade Editor. A block adds ground, or takes some away.
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import type { MeshElement } from "../models/meshElement.ts";
import type { ReliefNoise } from "./solidNoise.ts";

/**
 * A cone and a pyramid have their tip at the top. A wedge is a ramp: it is high at its back (-Z) and goes down to its
 * front (+Z). A ring lies flat. A "model" is a 3D model of the author.
 */
export const SOLID_FORMS = ["cube", "sphere", "cylinder", "model", "cone", "pyramid", "wedge", "ring"] as const;
export type SolidForm = (typeof SOLID_FORMS)[number];
/** The forms that can have round edges. */
export const ROUNDED_FORMS: readonly SolidForm[] = ["cube", "cylinder", "ring"];
/** How wide the hole of a ring is. 1 is the width of the whole ring. */
export const RING_HOLE = 0.6;

/** "write" adds ground. "erase" takes all the ground away, and "dig" only the ground of one material. */
export const SOLID_EFFECTS = ["write", "erase", "dig"] as const;
export type SolidEffect = (typeof SOLID_EFFECTS)[number];

/** The lowest and the highest value of each setting. The lengths are in metres. */
export const SOLID_SIDES_LIMITS = [3, 12] as const;
export const SOLID_ROUNDING_LIMITS = [0, 50] as const;
export const SOLID_RELIEF_LIMITS = { strength: [0, 50], size: [0.5, 200], seed: [0, 9999] } as const;

/** A block, in the frame of the piece that it is a part of. */
export interface Solid {
  readonly form: SolidForm;
  readonly effect: SolidEffect;
  readonly center: Vector3;
  /** In metres. For a model, it is how much the model is stretched. */
  readonly size: Vector3;
  /** In degrees. */
  readonly rotation: Vector3;
  /**
   * The material that it adds, or the one that it digs, such as "Rock_Type_00". A block that erases does not use it.
   */
  readonly material: string;
  /** The parts of a model. The other forms have none. */
  readonly mesh?: readonly MeshElement[] | undefined;
  /** How many sides a cylinder has. Without it, the cylinder is round. */
  readonly sides?: number | undefined;
  /** How round the edges are, in metres. */
  readonly rounding?: number | undefined;
  readonly relief?: SolidRelief | undefined;
}

/** Bumps on the surface of a block. They move and turn with the block. A model cannot have any. */
export type SolidRelief = {
  readonly noise: ReliefNoise;
  /** How far the bumps go, in and out, in metres. */
  readonly strength: number;
  /** How wide a bump is, in metres. */
  readonly size: number;
  /** Another number gives other bumps. */
  readonly seed: number;
  /** The bumps are only on the lower half of the block. They grow from its middle to its bottom. */
  readonly lowerHalf?: true | undefined;
};
