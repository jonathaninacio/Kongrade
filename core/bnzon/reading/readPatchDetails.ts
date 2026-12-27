/**
 * Reads what the author of a patch says of the mod: its version, its description, the names of its layers…
 */

import type { JsonObject } from "../../formats/json.ts";
import { requireJsonList } from "../../formats/readJson.ts";
import type { PatchDetails } from "../patchTypes.ts";
import { readOptionalText } from "./readField.ts";
import { checkShownName } from "./readShownName.ts";

const VERSION_LENGTH_MAX = 50;
const DESCRIPTION_LENGTH_MAX = 10_000;
const ADDRESS_LENGTH_MAX = 1000;
const LAYER_NAME_LENGTH_MAX = 200;
const LAYERS_MAX = 99;

export function readPatchDetails(json: JsonObject): PatchDetails {
  const version = readLimitedText(json, "version", VERSION_LENGTH_MAX);
  const layerCount = readLayerCount(json);
  return {
    version: version === null ? null : checkShownName(version, "patch.version", VERSION_LENGTH_MAX),
    description: readLimitedText(json, "description", DESCRIPTION_LENGTH_MAX),
    contact: readLimitedText(json, "contact", ADDRESS_LENGTH_MAX),
    website: readLimitedText(json, "website", ADDRESS_LENGTH_MAX),
    releaseNotes: readLimitedText(json, "releaseNotes", DESCRIPTION_LENGTH_MAX),
    layerCount,
    sublayerNames: readLayerNames(json, layerCount),
  };
}

function readLimitedText(json: JsonObject, key: string, longest: number): string | null {
  const text = readOptionalText(json, key, "patch");
  if (text !== null && text.length > longest) {
    throw new Error(`patch.${key} has ${text.length} characters; ${longest} at most.`);
  }
  return text;
}

/** How many layers of the game the mod makes. A patch that does not say makes one. */
function readLayerCount(json: JsonObject): number {
  const count = json["layerCount"] ?? 1;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > LAYERS_MAX) {
    throw new Error(`patch.layerCount must be how many layers the mod makes: a whole number from 1 to ${LAYERS_MAX}.`);
  }
  return count;
}

function readLayerNames(json: JsonObject, layerCount: number): string[] {
  const names = requireJsonList(json["sublayerNames"] ?? [], "patch.sublayerNames", "a list of texts when it is given");
  if (names.length > layerCount) {
    throw new Error(`patch.sublayerNames gives ${names.length} names for ${layerCount} layer(s).`);
  }
  return names.map((name, index) => {
    const where = `patch.sublayerNames[${index}]`;
    if (typeof name !== "string") {
      throw new Error(`${where} must be a text.`);
    }
    return checkShownName(name, where, LAYER_NAME_LENGTH_MAX);
  });
}
