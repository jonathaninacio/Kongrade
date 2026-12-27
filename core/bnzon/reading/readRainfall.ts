/**
 * Reads the rains of a piece: what falls on it, and where.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonObject, requireOneOf } from "../../formats/readJson.ts";
import { AREA_METRES } from "../../geometry/areaUnit.ts";
import { ANY_MATERIAL, RAINFALL_AREA_MODELS, type RainfallPaint } from "../../voxel/rain/rainfallAreas.ts";
import { RAIN_DROPS_MAX, RAIN_INTERVAL_MIN, RAINS_MAX } from "./patchLimits.ts";
import { ifGiven, readOptionalBoolean, readOptionalText, requireNumber, requirePositive, requirePositiveVector, requireVector } from "./readField.ts";
import { requireMaterialSlot } from "./readMaterial.ts";

const SLOPE_MAX = 180;

/**
 * The rains of a piece. The number of drops is limited for all of them together: the patcher follows each drop down to
 * the ground. `idSeed` gives its random numbers to a rain that has no seed.
 */
export function readRainfalls(rains: readonly JsonValue[], where: string, idSeed: string): RainfallPaint[] {
  if (rains.length > RAINS_MAX) {
    throw new Error(`${where} has ${rains.length} rains; ${RAINS_MAX} at most.`);
  }
  const read = rains.map((rain, index) => readRainfall(rain, `${where}[${index}]`, `${idSeed}/rainfall${index}`));
  const drops = read.reduce((total, rain) => total + dropsOf(rain), 0);
  if (drops > RAIN_DROPS_MAX) {
    throw new Error(`${where} would let ${drops} drops fall, ${RAIN_DROPS_MAX} at most: make the intervals larger or the areas smaller.`);
  }
  return read;
}

function readRainfall(json: JsonValue, where: string, defaultSeed: string): RainfallPaint {
  const rain = requireJsonObject(json, where, "an object");
  const numberOrZero = (key: string): number => ifGiven(rain, key, () => requireNumber(rain, key, where)) ?? 0;
  const digDepth = numberOrZero("digDepth");
  if (digDepth < 0) {
    throw new Error(`${where}.digDepth must be 0 or more.`);
  }
  return {
    model: requireOneOf(RAINFALL_AREA_MODELS, rain["model"] ?? "AreaCubeCenter", `${where}.model`),
    center: requireVector(rain, "center", where),
    rotation: requireVector(rain, "rotation", where),
    scale: requirePositiveVector(rain, "scale", where),
    material: requireMaterialSlot(rain, "material", where),
    target: rain["target"] === ANY_MATERIAL ? ANY_MATERIAL : requireMaterialSlot(rain, "target", where),
    shapeWidth: requirePositive(rain, "shapeWidth", where),
    shapeHeight: requirePositive(rain, "shapeHeight", where),
    shapeWidthRandomRange: numberOrZero("shapeWidthRandomRange"),
    shapeHeightRandomRange: numberOrZero("shapeHeightRandomRange"),
    interval: requirePositive(rain, "interval", where),
    intervalRandomRange: numberOrZero("intervalRandomRange"),
    seed: readOptionalText(rain, "seed", where) ?? defaultSeed,
    digDepth,
    onTop: readOptionalBoolean(rain, "onTop", where) || undefined,
    slopeLimit: readSlopeLimit(rain, where),
  };
}

/** The steepest ground that the rain stays on, in degrees. */
function readSlopeLimit(rain: JsonObject, where: string): number | undefined {
  const limit = ifGiven(rain, "slopeLimit", () => requireNumber(rain, "slopeLimit", where));
  if (limit !== undefined && (limit < 0 || limit > SLOPE_MAX)) {
    throw new Error(`${where}.slopeLimit must be from 0 to ${SLOPE_MAX} degrees.`);
  }
  return limit;
}

/** How many drops a rain lets fall: one every `interval` metres, on the whole area. */
function dropsOf({ scale, interval }: RainfallPaint): number {
  const step = Math.max(RAIN_INTERVAL_MIN, interval);
  return Math.ceil((AREA_METRES * scale[0]) / step) * Math.ceil((AREA_METRES * scale[2]) / step);
}
