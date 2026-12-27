/**
 * Reads the Write, Erase and Dig blocks that a piece is made of.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonList, requireJsonObject, requireOneOf } from "../../formats/readJson.ts";
import { readSolidRelief } from "../../voxel/solids/readSolidRelief.ts";
import { ROUNDED_FORMS, SOLID_EFFECTS, SOLID_FORMS, SOLID_ROUNDING_LIMITS, SOLID_SIDES_LIMITS, type SolidForm } from "../../voxel/solids/solidTypes.ts";
import type { PatchSolid } from "../voxelPieceTypes.ts";
import { SOLIDS_MAX } from "./patchLimits.ts";
import { ifGiven, requireNumber, requirePositiveVector, requireVector } from "./readField.ts";
import { requireMaterialSlot } from "./readMaterial.ts";
import { readModelFiles } from "./readModelFile.ts";

export function readSolids(value: JsonValue | undefined, where: string): PatchSolid[] {
  const shape = `a list of 1 to ${SOLIDS_MAX} solids`;
  const list = requireJsonList(value, where, shape);
  if (list.length === 0 || list.length > SOLIDS_MAX) {
    throw new Error(`${where} must be ${shape}.`);
  }
  const solids = list.map((item, index) => readSolid(item, `${where}[${index}]`));
  if (!solids.some((solid) => solid.effect === "write")) {
    throw new Error(`${where} needs at least one "write" solid.`);
  }
  return solids;
}

function readSolid(json: JsonValue, where: string): PatchSolid {
  const solid = requireJsonObject(json, where, 'an object { "form", "effect", "center", "size", "rotation", "material" }');
  const form = requireOneOf(SOLID_FORMS, solid["form"], `${where}.form`);
  if ((form === "model") !== (solid["model"] !== undefined)) {
    throw new Error(`${where}: a "model" solid, and only it, has "model" (its elements' files).`);
  }
  return {
    form,
    effect: requireOneOf(SOLID_EFFECTS, solid["effect"], `${where}.effect`),
    center: requireVector(solid, "center", where),
    size: requirePositiveVector(solid, "size", where),
    rotation: requireVector(solid, "rotation", where),
    material: requireMaterialSlot(solid, "material", where),
    sides: readSides(solid, where, form),
    rounding: readRounding(solid, where, form),
    relief: ifGiven(solid, "relief", (relief) => {
      if (form === "model") {
        throw new Error(`${where}.relief is not a model's.`);
      }
      return readSolidRelief(relief, `${where}.relief`);
    }),
    model: ifGiven(solid, "model", (model) => readModelFiles(model, `${where}.model`)),
  };
}

function readSides(solid: JsonObject, where: string, form: SolidForm): number | undefined {
  return ifGiven(solid, "sides", () => {
    const [fewest, most] = SOLID_SIDES_LIMITS;
    const sides = requireNumber(solid, "sides", where);
    if (form !== "cylinder" || !Number.isInteger(sides) || sides < fewest || sides > most) {
      throw new Error(`${where}.sides is a cylinder's: a whole number from ${fewest} to ${most}.`);
    }
    return sides;
  });
}

function readRounding(solid: JsonObject, where: string, form: SolidForm): number | undefined {
  return ifGiven(solid, "rounding", () => {
    const [least, most] = SOLID_ROUNDING_LIMITS;
    const rounding = requireNumber(solid, "rounding", where);
    if (!ROUNDED_FORMS.includes(form) || rounding < least || rounding > most) {
      throw new Error(`${where}.rounding is a cube's, a cylinder's or a ring's: a number from ${least} to ${most}.`);
    }
    return rounding;
  });
}
