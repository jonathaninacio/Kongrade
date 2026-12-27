/**
 * A rain of the game, and the area where it falls.
 *
 * The page of the editor reads this file too, so it depends on nothing but the geometry.
 */

import type { Box } from "../../geometry/box.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";

/**
 * The two shapes of area that are known, by their name in the game. Both are 10 metres wide for a scale of 1.
 *
 *   - "AreaCubeCenter" is a box, placed by its centre.
 *   - "AreaCylinderBase" is an upright cylinder, placed by its foot.
 */
export const RAINFALL_AREA_MODELS = ["AreaCubeCenter", "AreaCylinderBase"] as const;
export type RainfallAreaModel = (typeof RAINFALL_AREA_MODELS)[number];

/** Half the width of an area of scale 1, in metres. */
export const HALF_AREA = 5;

/** The target of a rain that falls on every material, except its own. */
export const ANY_MATERIAL = "*";

/** An area, in the frame of the map. The decor inside it is counted (core/voxel/decor/placedDecor.ts). */
export interface DecorArea {
  readonly model: RainfallAreaModel;
  readonly center: Vector3;
  /** In degrees. */
  readonly rotation: Vector3;
  readonly scale: Vector3;
}

/** The box of an area, in the frame of the area. */
export function areaBounds({ model, scale }: Pick<DecorArea, "model" | "scale">): Box {
  const half = mapVector(scale, (value) => HALF_AREA * Math.abs(value));
  return model === "AreaCylinderBase"
    ? { low: [-half[0], 0, -half[2]], high: [half[0], 2 * half[1], half[2]] }
    : { low: mapVector(half, (value) => -value), high: half };
}

/** A rain that changes the ground. All its lengths are in metres of the map. */
export interface RainfallPaint extends DecorArea {
  /** The material that the drops bring. */
  readonly material: string;
  /** The material that the drops change, or `ANY_MATERIAL`. */
  readonly target: string;
  /** The steepest ground that the drops change, in degrees: 0 is flat, 90 is a wall, 180 is a ceiling. */
  readonly slopeLimit?: number | undefined;
  /** Each drop changes a flat round shape of this size. The height goes along the normal of the ground. */
  readonly shapeWidth: number;
  readonly shapeHeight: number;
  /** The size of each drop changes by up to half of these. */
  readonly shapeWidthRandomRange: number;
  readonly shapeHeightRandomRange: number;
  /** The space between two drops. */
  readonly interval: number;
  /** The place of each drop changes by up to half of this. */
  readonly intervalRandomRange: number;
  /** The same seed always gives the same drops. */
  readonly seed: string;
  /**
   * How deep the rain digs. Then its material covers the new ground, whatever the ground is made of.
   *
   * Some rains of the game dig, but it is not known which of their fields says it. So the mod says it here.
   */
  readonly digDepth?: number | undefined;
  /**
   * Whether the rain adds its material on the ground, instead of changing the ground. No rain of the game does it.
   *
   * ⚠️ Fresh snow needs it. DK sinks in this material, so changing the ground into snow makes a hole.
   */
  readonly onTop?: boolean | undefined;
}

/** How many cells a piece needs on each side for the rains that add their material on it. */
export function rainGrowthCells(rains: readonly RainfallPaint[], cellSize: number, scale: readonly number[] = [1, 1, 1]): number {
  const smallest = Math.min(...scale.map(Math.abs)) || 1;
  // A coat can lie on another one, so their greatest heights are added. Half of each shape is above the ground.
  const thickest = rains.filter(({ onTop }) => onTop === true).reduce((sum, rain) => sum + (rain.shapeHeight + rain.shapeHeightRandomRange / 2) / 2, 0);
  return thickest > 0 ? Math.ceil(thickest / smallest / cellSize) + 1 : 0;
}
