/**
 * Reads the settings of a Write, Erase or Dig block.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, listOf, numberIn, oneOf, orNull, wholeNumberIn } from "../../../../core/formats/jsonReaders.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import { readSolidRelief } from "../../../../core/voxel/solids/readSolidRelief.ts";
import { SOLID_EFFECTS, SOLID_FORMS, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS } from "../../../../core/voxel/solids/solidTypes.ts";
import type { VoxelSolid } from "../../blocks/voxelSolid.ts";
import { MODEL_ELEMENTS_MAX } from "../importedModel.ts";
import { readId, readMaterial } from "./commonReaders.ts";

export function readVoxelSolid(value: JsonValue | undefined, where: string): VoxelSolid {
  const { read, readIfGiven } = fieldsOf(value, where);
  return withoutUndefined({
    form: read("form", oneOf(SOLID_FORMS)),
    effect: read("effect", oneOf(SOLID_EFFECTS)),
    material: read("material", readMaterial),
    model: readIfGiven("model", readId),
    partMaterials: readIfGiven("partMaterials", listOf(orNull(readMaterial), MODEL_ELEMENTS_MAX)),
    sides: readIfGiven("sides", wholeNumberIn(SOLID_SIDES_LIMITS)),
    rounding: readIfGiven("rounding", numberIn(SOLID_ROUNDING_LIMITS)),
    relief: readIfGiven("relief", readSolidRelief),
    reliefOff: readIfGiven("reliefOff", readTrue),
  });
}

function readTrue(value: JsonValue | undefined, where: string): true {
  if (value !== true) {
    throw new Error(`${where} must be true when present.`);
  }
  return value;
}
