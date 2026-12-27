/**
 * Reads the text of a .bnzon file, checks everything in it, and returns a typed patch.
 *
 * A patch can come from anyone, so nothing in it is trusted. Every field is checked. An error says where the problem is
 * ("operations[3].field") and what is expected there. After this point, the code only works with typed data.
 */

import { errorMessage } from "../errorMessage.ts";
import { type JsonObject, type JsonValue, parseJson } from "../formats/json.ts";
import { requireJsonList, requireJsonObject } from "../formats/readJson.ts";
import type { BnzonOperation } from "./bnzonTypes.ts";
import { BNZON_FORMAT_NAME, BNZON_FORMAT_VERSION, type BnzonPatch } from "./patchTypes.ts";
import { OPERATIONS_MAX } from "./reading/patchLimits.ts";
import { checkTexts, type PatchContext, readOptionalBoolean, requireText } from "./reading/readField.ts";
import { changedMapOf, readOperation } from "./reading/readOperation.ts";
import { readPatchDetails } from "./reading/readPatchDetails.ts";
import { readPatchPlace } from "./reading/readPatchPlace.ts";
import { checkShownName } from "./reading/readShownName.ts";

const VERSION_LENGTH_MAX = 100;
const NAME_LENGTH_MAX = 200;
const ID_NAMESPACE_LENGTH_MAX = 1000;

export function parseBnzon(text: string): BnzonPatch {
  const json = requireJsonObject(readJsonText(text), "A .bnzon file", "one JSON object");
  checkFormat(json);
  const operations = requireJsonList(json["operations"], "patch.operations", "a list");
  if (operations.length > OPERATIONS_MAX) {
    throw new Error(`patch.operations has ${operations.length} operations; ${OPERATIONS_MAX} at most.`);
  }
  checkTexts(json, "patch");
  const { place, defaultScenarios } = readPatchPlace(json);
  const details = readPatchDetails(json);
  const shownName = (key: string, longest: number): string => checkShownName(requireText(json, key, "patch"), `patch.${key}`, longest);
  return {
    formatVersion: BNZON_FORMAT_VERSION,
    ...place,
    ...details,
    recompVersion: shownName("recompVersion", VERSION_LENGTH_MAX),
    game: shownName("game", NAME_LENGTH_MAX),
    gameVersion: shownName("gameVersion", VERSION_LENGTH_MAX),
    tool: shownName("tool", NAME_LENGTH_MAX),
    name: shownName("name", NAME_LENGTH_MAX),
    author: shownName("author", NAME_LENGTH_MAX),
    idNamespace: shownName("idNamespace", ID_NAMESPACE_LENGTH_MAX),
    risky: readOptionalBoolean(json, "risky", "patch"),
    operations: readOperations(operations, place.map, { isSublayer: place.kind === "sublayer", defaultScenarios }),
  };
}

function readJsonText(text: string): JsonValue {
  try {
    return parseJson(text);
  } catch (error: unknown) {
    throw new Error(`This .bnzon file is not valid JSON: ${errorMessage(error)}`);
  }
}

function checkFormat(json: JsonObject): void {
  if (json["format"] !== BNZON_FORMAT_NAME) {
    throw new Error(`This is not a .bnzon patch: its "format" must be "${BNZON_FORMAT_NAME}".`);
  }
  const version = json["formatVersion"];
  if (version !== BNZON_FORMAT_VERSION) {
    throw new Error(`This patch uses format version ${JSON.stringify(version)}; this tool reads version ${BNZON_FORMAT_VERSION}.`);
  }
}

/** The operations of the patch. They can only change `map`. */
function readOperations(operations: readonly JsonValue[], map: string, context: PatchContext): BnzonOperation[] {
  return operations.map((json, index) => {
    const where = `operations[${index}]`;
    const operation = readOperation(json, where, context);
    const changed = changedMapOf(operation);
    if (changed !== null && changed !== map) {
      throw new Error(
        `${where} (${operation.operation}) changes the map "${changed}", but this patch only changes "${map}" (its "map"). ` +
          "A patch changes one map only.",
      );
    }
    return operation;
  });
}
