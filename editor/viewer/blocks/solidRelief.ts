/**
 * The bumps on the surface of a Write, Erase or Dig block. A block without bumps is smooth.
 */

import type { SolidRelief } from "../../../core/voxel/solids/solidTypes.ts";
import type { VoxelSolid } from "./voxelSolid.ts";

/** The settings that a smooth block shows. */
const SMOOTH: SolidRelief = { noise: "perlin", strength: 0, size: 10, seed: 1 };
/** How high the bumps are when they are turned on for a smooth block, in metres. */
const FIRST_STRENGTH = 2;

export function reliefOf({ relief = SMOOTH }: VoxelSolid): SolidRelief {
  return relief;
}

export function hasRelief({ relief, reliefOff }: VoxelSolid): boolean {
  return relief !== undefined && relief.strength > 0 && reliefOff !== true;
}

/** The block with these bumps. Without a height, it becomes smooth. */
export function withRelief(solid: VoxelSolid, relief: SolidRelief): VoxelSolid {
  return { ...solid, relief: relief.strength > 0 ? relief : undefined };
}

/**
 * The block with its bumps turned on or off. When they are off, the block keeps their settings, but it is neither baked
 * nor exported with them.
 */
export function withReliefOn(solid: VoxelSolid, isOn: boolean): VoxelSolid {
  if (isOn) {
    return { ...solid, relief: visibleRelief(reliefOf(solid)), reliefOff: undefined };
  }
  return { ...solid, reliefOff: solid.relief === undefined ? undefined : true };
}

/** The same settings, with bumps when they had none. */
export function visibleRelief(relief: SolidRelief): SolidRelief {
  return relief.strength > 0 ? relief : { ...relief, strength: FIRST_STRENGTH };
}
