/**
 * Reads the body that an author made for a voxel character.
 */

import { isJsonList, type JsonObject, type JsonValue } from "../../formats/json.ts";
import { requireJsonObject, requireOneOf } from "../../formats/readJson.ts";
import type { Vector3 } from "../../geometry/vector3.ts";
import { type NpcSilhouette, SILHOUETTE_ANIMATIONS, SILHOUETTE_BODY_LOOKS, SILHOUETTE_EYES, SILHOUETTE_FOLLOWS } from "../characterTypes.ts";
import { ifGiven, readTextList } from "./readField.ts";
import { checkModelFile } from "./readModelFile.ts";

const SILHOUETTE_FIELDS: readonly string[] = ["models", "follow", "materialId", "eyes", "animations", "materials", "eyesAt", "bodyLook"];
/** The body of a voxel character of the game ("VoxelBodyDodgeBoy"). */
const NPC_SHAPE_PATTERN = /^VoxelBody[A-Za-z0-9_]{1,64}$/;
/** A voxel material of the game ("VoxelNPC012"). */
const VOXEL_MATERIAL_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,38}$/;
const MATERIAL_ID_LIMIT = 2 ** 31;

export function requireVoxelNpcShape(object: JsonObject, key: string, where: string): string {
  const value = object[key];
  if (typeof value !== "string" || !NPC_SHAPE_PATTERN.test(value)) {
    throw new Error(`${where}.${key} must be a body shape of the game's voxel NPCs, such as "VoxelBodyDodgeBoy".`);
  }
  return value;
}

export function readNpcSilhouette(value: JsonValue, where: string): NpcSilhouette {
  const silhouette = requireJsonObject(value, where, 'an object { "models" }');
  const unknownField = Object.keys(silhouette).find((key) => !SILHOUETTE_FIELDS.includes(key));
  if (unknownField !== undefined) {
    throw new Error(`${where}.${unknownField} is not known: a silhouette only has ${SILHOUETTE_FIELDS.map((field) => `"${field}"`).join(", ")}.`);
  }
  const models = readBodyModels(silhouette, where);
  return {
    models,
    follow: ifGiven(silhouette, "follow", (given) => requireOneOf(SILHOUETTE_FOLLOWS, given, `${where}.follow`)),
    materialId: ifGiven(silhouette, "materialId", (given) => readMaterialId(given, `${where}.materialId`)),
    eyes: ifGiven(silhouette, "eyes", (given) => requireOneOf(SILHOUETTE_EYES, given, `${where}.eyes`)),
    animations: ifGiven(silhouette, "animations", (given) => requireOneOf(SILHOUETTE_ANIMATIONS, given, `${where}.animations`)),
    materials: ifGiven(silhouette, "materials", (given) => readBodyMaterials(given, `${where}.materials`, models)),
    eyesAt: ifGiven(silhouette, "eyesAt", (given) => readEyesPlace(given, `${where}.eyesAt`)),
    bodyLook: ifGiven(silhouette, "bodyLook", (given) => requireOneOf(SILHOUETTE_BODY_LOOKS, given, `${where}.bodyLook`)),
  };
}

function readBodyModels(silhouette: JsonObject, where: string): string[] {
  const models = readTextList(silhouette, "models", where);
  if (models.length === 0) {
    throw new Error(`${where}.models must name at least one STL file.`);
  }
  if (new Set(models).size !== models.length) {
    throw new Error(`${where}.models names a file twice.`);
  }
  models.forEach((file) => checkModelFile(file, `${where}.models`));
  return models;
}

/** The voxel material of each model, by its file. */
function readBodyMaterials(value: JsonValue, where: string, models: readonly string[]): Record<string, string> {
  const materials: Record<string, string> = {};
  for (const [file, material] of Object.entries(requireJsonObject(value, where, 'an object { "<file>.stl": "<material>" }'))) {
    if (!models.includes(file)) {
      throw new Error(`${where} names "${file}", which is not one of its models.`);
    }
    if (typeof material !== "string" || !VOXEL_MATERIAL_PATTERN.test(material)) {
      throw new Error(`${where}["${file}"] must be the name of a voxel material of the game, such as "VoxelNPC012".`);
    }
    materials[file] = material;
  }
  return materials;
}

function readMaterialId(value: JsonValue, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value >= MATERIAL_ID_LIMIT) {
    throw new Error(`${where} must be a whole number from 0.`);
  }
  return value;
}

/** The place of the eyes. This field is the only one that writes a place as a list: [x, y, z]. */
function readEyesPlace(value: JsonValue, where: string): Vector3 {
  const [x, y, z, ...others] = isJsonList(value) ? value : [];
  if (typeof x !== "number" || typeof y !== "number" || typeof z !== "number" || others.length > 0 || ![x, y, z].every(Number.isFinite)) {
    throw new Error(`${where} must be three numbers [x, y, z], in metres from the NPC's feet.`);
  }
  return [x, y, z];
}
