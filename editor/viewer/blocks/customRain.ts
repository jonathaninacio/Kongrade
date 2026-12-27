/**
 * The Custom rain block: drops fall in an area, and each one leaves a bit of a material on the ground of the mod.
 *
 * The game has no such block. The patcher makes the pieces of ground again with what the drops leave on them. "Bake"
 * shows the same thing in the editor.
 *
 * The area is a box or a cylinder. The place of a box is its middle, and the place of a cylinder is the middle of its
 * bottom.
 */

import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { RainfallAreaModel } from "../../../core/voxel/rain/rainfallAreas.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { withPlacementTransformed } from "../document/movePlacements.ts";
import { placementWithId, withPlacementChanged } from "../document/placementList.ts";
import { CUSTOM_RAIN_KEY, CUSTOM_RAIN_NAME } from "./blockKeys.ts";
import { DIG_DEPTH_MAX } from "./pieceCells.ts";

/**
 * What a drop does. "paint": the ground that it touches becomes the material. "onTop": it adds some material on the
 * ground. "dig": it digs, and the bottom of the hole becomes the material.
 */
export const RAIN_BEHAVIOURS = ["paint", "onTop", "dig"] as const;
export type RainBehaviour = (typeof RAIN_BEHAVIOURS)[number];

/** The lengths are in metres. A "jitter" is how much a number can change from one drop to another. */
export type CustomRain = {
  /** The shape of the area. */
  readonly model: RainfallAreaModel;
  /** The distance between two drops. */
  readonly interval: number;
  readonly intervalJitter: number;
  /** The size of what a drop leaves. The height goes away from the ground. */
  readonly width: number;
  readonly widthJitter: number;
  readonly height: number;
  readonly heightJitter: number;
  /** The steepest ground that a drop can touch, in degrees: 90 is a wall, and 180 is a ceiling. */
  readonly slopeLimit: number;
  /** The drops fall in other places when this number changes. */
  readonly seed: number;
  readonly behaviour: RainBehaviour;
  /** How deep the drops dig, when they dig. */
  readonly digDepth: number;
  /** The material, such as "Snow_Type_00". Each piece finds it in its own palette. */
  readonly material: string;
  /** The palette where the user chose the material. It only gives the name of the material. */
  readonly palette: string | null;
  /** The only material that the drops can touch. Null: they touch them all. */
  readonly target: string | null;
  /** The rain with the lowest number falls first. */
  readonly priority: number;
};

export const CUSTOM_RAIN_LIMITS = {
  interval: [0.25, 20],
  intervalJitter: [0, 20],
  width: [0.25, 20],
  widthJitter: [0, 20],
  height: [0.1, 10],
  heightJitter: [0, 10],
  slopeLimit: [0, 180],
  seed: [0, 999999],
  digDepth: [0.05, DIG_DEPTH_MAX],
  priority: [-100, 100],
} as const;

/** The settings that have a slider in the Properties. */
export const RAIN_SLIDERS = ["interval", "intervalJitter", "width", "widthJitter", "height", "heightJitter", "slopeLimit", "digDepth"] as const;
export type RainSlider = (typeof RAIN_SLIDERS)[number];

/** The step of each slider. */
export const CUSTOM_RAIN_STEPS: Readonly<Record<RainSlider, number>> = {
  interval: 0.25,
  intervalJitter: 0.25,
  width: 0.25,
  widthJitter: 0.25,
  height: 0.1,
  heightJitter: 0.1,
  slopeLimit: 5,
  digDepth: 0.05,
};

/** A new rain puts a thick coat of snow on the ground. */
export const DEFAULT_CUSTOM_RAIN: CustomRain = {
  model: "AreaCubeCenter",
  interval: 1,
  intervalJitter: 1,
  width: 3,
  widthJitter: 1,
  height: 2.5,
  heightJitter: 0.5,
  slopeLimit: 90,
  seed: 1,
  behaviour: "onTop",
  digDepth: 0.5,
  material: "Snow_Type_00",
  palette: null,
  target: null,
  priority: 0,
};

/** The size of a new area, in tens of metres. */
const NEW_SCALE: Vector3 = [6, 4, 6];
/** The bottom of a new area is this far under the point where the user clicked, in metres. So the drops fall on it. */
const NEW_AREA_BELOW = 10;

export function isCustomRain({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === CUSTOM_RAIN_KEY;
}

export function customRainOf({ customRain = DEFAULT_CUSTOM_RAIN }: Pick<ModPlacement, "customRain">): CustomRain {
  return customRain;
}

/** `at` is the point where the user clicked. */
export function newCustomRain([x, y, z]: Vector3): NewPlacement {
  const position: Vector3 = [x, y + (AREA_METRES / 2) * NEW_SCALE[1] - NEW_AREA_BELOW, z];
  return { assetKey: CUSTOM_RAIN_KEY, label: CUSTOM_RAIN_NAME, position, rotation: [0, 0, 0], scale: NEW_SCALE };
}

export function withCustomRain(document: ModDocument, id: string, customRain: CustomRain): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isCustomRain(placement) ? { ...placement, customRain } : placement));
}

/**
 * The rain with another shape. The area stays where it is, so its place changes from its middle to its bottom, or back.
 */
export function withCustomRainModel(document: ModDocument, id: string, model: RainfallAreaModel): ModDocument {
  const placement = placementWithId(document, id);
  if (placement === undefined || !isCustomRain(placement) || customRainOf(placement).model === model) {
    return document;
  }
  const [x, y, z] = placement.position;
  const half = (AREA_METRES / 2) * placement.scale[1];
  const moved = withPlacementTransformed(document, id, { position: [x, model === "AreaCylinderBase" ? y - half : y + half, z] });
  return withCustomRain(moved, id, { ...customRainOf(placement), model });
}

/**
 * The materials that a rain can touch: the ones of the pieces of ground of the mod, and the ones that the rains leave.
 * `slotsOf` gives the materials of the copy of a piece, and null for any other element.
 */
export function rainTargets({ placements }: ModDocument, slotsOf: (placement: ModPlacement) => readonly string[] | null): string[] {
  const materialsOf = (placement: ModPlacement): readonly string[] =>
    isCustomRain(placement) ? [customRainOf(placement).material] : (slotsOf(placement) ?? []).map((slot) => placement.materials?.[slot] ?? slot);
  return [...new Set(placements.flatMap(materialsOf))].sort((first, second) => first.localeCompare(second));
}
