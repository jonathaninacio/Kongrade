/**
 * The settings of a rain that leaves a material on the ground. The game has two classes for it,
 * `VoxelObjectProcedureRainfall2` and `VoxelObjectProcedureMetaRainfall`. Drops fall from the top of an area. Each one
 * leaves a small shape where it lands.
 * The name of a setting and its values in the 3,010 rains of the game say what it does:
 * - CheckInterval, CheckIntervalRandomRange: the distance between two drops, and how far each one strays;
 * - ShapeWidth, ShapeHeight and their random ranges: the size of what a drop leaves, in metres;
 * - RainfallShape: the shape of what a drop leaves;
 * - EditThresholdDegree: the steepest slope that gets the rain. 90 goes up to the walls, and 180 to the ceilings;
 * - CeilCheckLength: the ground stays dry under a ceiling closer than this, in metres;
 * - IsUseHitNormal: the shape follows the ground instead of standing straight;
 * - PoseRandomRangeDegree: how much a shape can turn by chance;
 * - TargetMaterialType: the only material that gets the rain. "Invalid" means all of them;
 * - VoxelEditMode: 3 colours the ground, and 0 seems to add some.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { numberOfField, plainValue, textOfField } from "../../../core/formats/plainFields.ts";
import { isOneOf } from "../../../core/lists.ts";
import { RAINFALL_AREA_MODELS, type RainfallAreaModel } from "../../../core/voxel/rain/rainfallAreas.ts";

export type RainfallEffect = "paint" | "add" | "other";

export interface RainfallSettings {
  readonly interval: number;
  readonly intervalJitter: number;
  readonly width: number;
  readonly widthJitter: number;
  readonly height: number;
  readonly heightJitter: number;
  /** The number that the game gives to the shape. Almost all of its rains have 0. */
  readonly shape: number;
  readonly slopeLimit: number;
  readonly ceilingCheck: number;
  readonly followsSurface: boolean;
  readonly turnJitter: number;
  /** The material that it falls on, such as "Rock_Type_04". Null: it falls on all of them. */
  readonly target: string | null;
  /** The material that it leaves, such as "Sand_Type_02". Null when the rain names none. */
  readonly material: string | null;
  readonly effect: RainfallEffect;
}

function numberField(fields: JsonObject, key: string, fallback: number): number {
  return numberOfField(fields, key) ?? fallback;
}

function slotOf(fields: JsonObject, typeKey: string, slotKey: string): string | null {
  const type = textOfField(fields, typeKey);
  return type === null || type === "Invalid" ? null : `${type}_Type_${String(numberField(fields, slotKey, 0)).padStart(2, "0")}`;
}

/** The settings of a rain. Null when the element is not a rain. */
export function readRainfall(object: { readonly className: string; readonly fields: JsonObject }): RainfallSettings | null {
  if (!object.className.includes("Rainfall")) {
    return null;
  }
  const { fields } = object;
  const mode = numberField(fields, "VoxelEditMode", 3);
  return {
    interval: numberField(fields, "CheckInterval", 1),
    intervalJitter: numberField(fields, "CheckIntervalRandomRange", 0),
    width: numberField(fields, "ShapeWidth", 1),
    widthJitter: numberField(fields, "ShapeWidthRandomRange", 0),
    height: numberField(fields, "ShapeHeight", 1),
    heightJitter: numberField(fields, "ShapeHeightRandomRange", 0),
    shape: numberField(fields, "RainfallShape", 0),
    slopeLimit: numberField(fields, "EditThresholdDegree", 90),
    ceilingCheck: numberField(fields, "CeilCheckLength", 0),
    followsSurface: plainValue(fields["IsUseHitNormal"]) !== false,
    turnJitter: numberField(fields, "PoseRandomRangeDegree", 0),
    target: slotOf(fields, "TargetMaterialType", "TargetMaterialTypeSlotId"),
    material: slotOf(fields, "MaterialType", "MaterialTypeSlotId"),
    effect: mode === 3 ? "paint" : mode === 0 ? "add" : "other",
  };
}

/**
 * A rain's area as the painter takes it (its "ModelName", Translate, Rotate, Scale: core/voxel/rain/rainfallAreas.ts),
 * or null when it is not one the painter knows.
 */
export function rainfallAreaOf(object: {
  readonly fields: JsonObject;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}): { model: RainfallAreaModel; center: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] } | null {
  const model = textOfField(object.fields, "ModelName") ?? "AreaCubeCenter";
  return isOneOf(RAINFALL_AREA_MODELS, model) ? { model, center: [...object.position], rotation: [...object.rotation], scale: [...object.scale] } : null;
}
