/**
 * Reads the settings that change the shape of a block: the sides of a cylinder, the round edges and the bumps.
 */

import type { JsonObject } from "../../formats/json.ts";
import { requireNumberIn, requireWholeNumberIn } from "../../formats/readJson.ts";
import { readSolidRelief } from "./readSolidRelief.ts";
import { type Solid, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS } from "./solidTypes.ts";

/** A setting that is not in the file is not in the result. */
export function readSolidShape({ sides, rounding, relief }: JsonObject, where: string): Pick<Solid, "sides" | "rounding" | "relief"> {
  return {
    ...(sides === undefined ? {} : { sides: requireWholeNumberIn(sides, `${where}.sides`, SOLID_SIDES_LIMITS) }),
    ...(rounding === undefined ? {} : { rounding: requireNumberIn(rounding, `${where}.rounding`, SOLID_ROUNDING_LIMITS) }),
    ...(relief === undefined ? {} : { relief: readSolidRelief(relief, `${where}.relief`) }),
  };
}
