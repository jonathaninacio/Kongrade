/**
 * Reads the bumps of a block, from a session or from a patch.
 */

import type { JsonValue } from "../../formats/json.ts";
import { requireJsonObject, requireOneOf } from "../../formats/readJson.ts";
import { RELIEF_NOISES } from "./solidNoise.ts";
import { SOLID_RELIEF_LIMITS, type SolidRelief } from "./solidTypes.ts";

/** An old file can have no noise: it is then "perlin". It can also have "layers", which is not used any more. */
export function readSolidRelief(value: JsonValue | undefined, where: string): SolidRelief {
  const { noise = "perlin", strength, size, seed, lowerHalf } = requireJsonObject(value, where, 'an object { "noise", "strength", "size", "seed" }');
  if (lowerHalf !== undefined && typeof lowerHalf !== "boolean") {
    throw new Error(`${where}.lowerHalf must be true or false.`);
  }
  return {
    noise: requireOneOf(RELIEF_NOISES, noise, `${where}.noise`),
    strength: readReliefNumber("strength", strength, where),
    size: readReliefNumber("size", size, where),
    seed: readReliefNumber("seed", seed, where),
    ...(lowerHalf === true ? { lowerHalf } : {}),
  };
}

function readReliefNumber(key: keyof typeof SOLID_RELIEF_LIMITS, value: JsonValue | undefined, where: string): number {
  const [low, high] = SOLID_RELIEF_LIMITS[key];
  const mustBeWhole = key === "seed";
  if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high || (mustBeWhole && !Number.isInteger(value))) {
    throw new Error(`${where}.${key} must be ${mustBeWhole ? "a whole number" : "a number"} from ${low} to ${high}.`);
  }
  return value;
}
