/**
 * Reads the settings of a Custom rain block.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, numberIn, oneOf, orNull, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { RAINFALL_AREA_MODELS } from "../../../../core/voxel/rain/rainfallAreas.ts";
import { CUSTOM_RAIN_LIMITS, type CustomRain, RAIN_BEHAVIOURS } from "../../blocks/customRain.ts";
import { readMaterial, readPalette } from "./commonReaders.ts";

export function readCustomRain(value: JsonValue | undefined, where: string): CustomRain {
  const { read } = fieldsOf(value, where);
  const readNumber = (name: keyof typeof CUSTOM_RAIN_LIMITS): number => read(name, numberIn(CUSTOM_RAIN_LIMITS[name]));
  return {
    model: read("model", oneOf(RAINFALL_AREA_MODELS)),
    interval: readNumber("interval"),
    intervalJitter: readNumber("intervalJitter"),
    width: readNumber("width"),
    widthJitter: readNumber("widthJitter"),
    height: readNumber("height"),
    heightJitter: readNumber("heightJitter"),
    slopeLimit: readNumber("slopeLimit"),
    seed: read("seed", wholeNumberIn(CUSTOM_RAIN_LIMITS.seed)),
    behaviour: read("behaviour", oneOf(RAIN_BEHAVIOURS)),
    digDepth: readNumber("digDepth"),
    material: read("material", readMaterial),
    palette: read("palette", orNull(readPalette)),
    target: read("target", orNull(readMaterial)),
    priority: read("priority", wholeNumberIn(CUSTOM_RAIN_LIMITS.priority)),
  };
}
