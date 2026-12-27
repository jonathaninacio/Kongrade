/**
 * Puts a drawing where its element stands.
 */

import type { Object3D } from "three";
import type { Placement } from "../../../core/geometry/affine.ts";
import { DEGREES } from "../../../core/geometry/angles.ts";

/** The game turns an element around Z, then Y, then X. */
export function placeCopy(target: Object3D, { position, rotation, scale }: Placement): void {
  target.position.set(...position);
  target.rotation.set(rotation[0] * DEGREES, rotation[1] * DEGREES, rotation[2] * DEGREES, "ZYX");
  target.scale.set(...scale);
}
