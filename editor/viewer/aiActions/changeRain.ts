/**
 * Changes a custom rain for the AI, as its Properties do.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, oneOf, orNull, ownFieldsOf, wholeNumberIn } from "../../../core/formats/jsonReaders.ts";
import type { RainfallAreaModel } from "../../../core/voxel/rain/rainfallAreas.ts";
import {
  CUSTOM_RAIN_LIMITS,
  CUSTOM_RAIN_STEPS,
  type CustomRain,
  customRainOf,
  isCustomRain,
  RAIN_BEHAVIOURS,
  RAIN_SLIDERS,
  withCustomRain,
  withCustomRainModel,
} from "../blocks/customRain.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { elementOfKind } from "./elements.ts";
import { numberBySteps } from "./numberBySteps.ts";

const RAIN_SHAPES = ["box", "cylinder"] as const;
const MODEL_OF_SHAPE: Readonly<Record<(typeof RAIN_SHAPES)[number], RainfallAreaModel>> = { box: "AreaCubeCenter", cylinder: "AreaCylinderBase" };

/** The mod with a changed rain. `targets`: the materials that a rain of the mod can touch. */
export function withRainChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject, targets: readonly string[]): ModDocument {
  const block = elementOfKind(document, id, isCustomRain, "a custom rain");
  const fields = ownFieldsOf(given);
  const shape = fields.readIfGiven("shape", oneOf(RAIN_SHAPES));
  const shaped = shape === undefined ? document : withCustomRainModel(document, block.id, MODEL_OF_SHAPE[shape]);
  const current = customRainOf(elementOfKind(shaped, block.id, isCustomRain, "a custom rain"));
  const behaviour = fields.readIfGiven("behaviour", oneOf(RAIN_BEHAVIOURS)) ?? current.behaviour;
  if (given["digDepth"] !== undefined && behaviour !== "dig") {
    throw new Error("Only a digging rain (behaviour dig) has a digDepth.");
  }
  const target = readTarget(fields, current, targets);
  const rain: CustomRain = {
    ...withSliders(current, fields),
    behaviour,
    seed: fields.readIfGiven("seed", wholeNumberIn(CUSTOM_RAIN_LIMITS.seed)) ?? current.seed,
    priority: fields.readIfGiven("priority", wholeNumberIn(CUSTOM_RAIN_LIMITS.priority)) ?? current.priority,
    target: target === undefined ? current.target : target,
  };
  return withCustomRain(shaped, block.id, rain);
}

/** The rain with the sliders that the AI gave. */
function withSliders(rain: CustomRain, { readIfGiven }: JsonFields): CustomRain {
  return RAIN_SLIDERS.reduce((changed, slider) => {
    const value = readIfGiven(slider, numberBySteps(CUSTOM_RAIN_LIMITS[slider], CUSTOM_RAIN_STEPS[slider]));
    return value === undefined ? changed : { ...changed, [slider]: value };
  }, rain);
}

/** Null: any material. The material that the rain has now is always allowed. */
function readTarget({ readIfGiven }: JsonFields, { target }: CustomRain, targets: readonly string[]): string | null | undefined {
  const allowed = target === null ? targets : [...new Set([...targets, target])];
  return readIfGiven("target", orNull(oneOf(allowed)));
}
