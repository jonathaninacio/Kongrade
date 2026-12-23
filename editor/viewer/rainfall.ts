/**
 * The settings of a material "rainfall" of the voxel list (`VoxelObjectProcedureRainfall2`,
 * `VoxelObjectProcedureMetaRainfall`): inside its volume, drops fall from the top, and each drop that hits the terrain
 * leaves a small shape of matter or of colour there.
 *
 * What each setting does is read from its name and from its values in the game's 3,010 rainfalls; it is not checked
 * in the game's code yet:
 *   - CheckInterval (m) and CheckIntervalRandomRange: the distance between two drops, and how far each one strays;
 *   - ShapeWidth, ShapeHeight (m) and their random ranges: the size of what each drop leaves; RainfallShape: its shape;
 *   - EditThresholdDegree: the steepest slope that gets the rain (90: up to walls; 180: ceilings too);
 *   - CeilCheckLength (m): a surface with a ceiling closer than this above it stays dry;
 *   - IsUseHitNormal: the shape follows the surface instead of standing upright; PoseRandomRangeDegree: random turn;
 *   - TargetMaterialType: the rain only lands on this material ("Invalid": on any);
 *   - VoxelEditMode: 3 (2,981 times) seems to colour the surface, 0 (17 times) to add matter.
 */
import { RAINFALL_AREA_MODELS, type RainfallAreaModel } from "../../core/voxel/rainfallAreas.ts";

export type RainfallEffect = "paint" | "add" | "other";

export interface RainfallSettings {
  readonly interval: number;
  readonly intervalJitter: number;
  readonly width: number;
  readonly widthJitter: number;
  readonly height: number;
  readonly heightJitter: number;
  /** The game's shape number (0 in 2,924 of 3,010 rainfalls). */
  readonly shape: number;
  readonly slopeLimit: number;
  readonly ceilingCheck: number;
  readonly followsSurface: boolean;
  readonly turnJitter: number;
  /** The material it lands on ("Rock_Type_04"), or null for any. */
  readonly target: string | null;
  /** The material it leaves ("Sand_Type_02"), or null when none is given. */
  readonly material: string | null;
  readonly effect: RainfallEffect;
}

/** A field without its type tag ({ "$f32": 1.5 } gives 1.5). */
function plain(fields: Readonly<Record<string, unknown>>, key: string): unknown {
  const value = fields[key];
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value);
    const first = entries[0];
    if (entries.length === 1 && first !== undefined && first[0].startsWith("$")) {
      return first[1];
    }
  }
  return value;
}

function numberField(fields: Readonly<Record<string, unknown>>, key: string, fallback: number): number {
  const value = plain(fields, key);
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function slotOf(fields: Readonly<Record<string, unknown>>, typeKey: string, slotKey: string): string | null {
  const type = plain(fields, typeKey);
  if (typeof type !== "string" || type === "" || type === "Invalid") {
    return null;
  }
  return `${type}_Type_${String(numberField(fields, slotKey, 0)).padStart(2, "0")}`;
}

/** The settings of a rainfall, or null when the element is not one. */
export function readRainfall(object: { readonly className: string; readonly fields: Readonly<Record<string, unknown>> }): RainfallSettings | null {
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
    followsSurface: plain(fields, "IsUseHitNormal") !== false,
    turnJitter: numberField(fields, "PoseRandomRangeDegree", 0),
    target: slotOf(fields, "TargetMaterialType", "TargetMaterialTypeSlotId"),
    material: slotOf(fields, "MaterialType", "MaterialTypeSlotId"),
    effect: mode === 3 ? "paint" : mode === 0 ? "add" : "other",
  };
}

/**
 * A rain's area as the painter takes it (its "ModelName", Translate, Rotate, Scale: core/voxel/rainfallAreas.ts), or
 * null when it is not one the painter knows.
 */
export function rainfallAreaOf(object: {
  readonly fields: Readonly<Record<string, unknown>>;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
}): { model: RainfallAreaModel; center: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] } | null {
  const model = plain(object.fields, "ModelName") ?? "AreaCubeCenter";
  if (typeof model !== "string" || !(RAINFALL_AREA_MODELS as readonly string[]).includes(model)) {
    return null;
  }
  return { model: model as RainfallAreaModel, center: [...object.position], rotation: [...object.rotation], scale: [...object.scale] };
}
