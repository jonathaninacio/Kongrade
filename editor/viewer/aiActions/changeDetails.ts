/**
 * Changes the details of a mod for the AI, and says why a mod cannot be exported yet.
 */

import { isJsonList, type JsonObject, type JsonValue } from "../../../core/formats/json.ts";
import { ownFieldsOf, readText } from "../../../core/formats/jsonReaders.ts";
import { isOneOf } from "../../../core/lists.ts";
import { withOtherScenarios } from "../document/gameLayer.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { EMPTY_MOD_INFO, type ModInfo, withModInfo } from "../document/modInfo.ts";
import type { ModPatchBlocker } from "../export/exportTypes.ts";

const DETAILS = ["name", "author", "version", "description", "contact", "website", "releaseNotes"] as const satisfies readonly (keyof ModInfo)[];

/** `presentIn` is the list of the scenarios that a game layer is in. `scenarios` are all those of its map. */
export function withDetailsChanged(document: ModDocument, given: JsonObject, scenarios: readonly number[]): ModDocument {
  const { readIfGiven } = ownFieldsOf(given);
  const info = DETAILS.reduce<ModInfo>((changed, name) => {
    const typed = readIfGiven(name, readText);
    return typed === undefined ? changed : { ...changed, [name]: typed };
  }, document.info ?? EMPTY_MOD_INFO);
  const changed = withModInfo(document, info);
  return given["presentIn"] === undefined ? changed : withPresentIn(changed, given["presentIn"], scenarios);
}

/** A game layer always stays in the scenario where the user opened it. */
function withPresentIn(document: ModDocument, given: JsonValue, scenarios: readonly number[]): ModDocument {
  if (document.kind !== "gameLayer") {
    throw new Error("presentIn is only for a mod that changes a map of the game. A sublayer is in the same scenarios as the floor above it.");
  }
  const chosen = isJsonList(given) ? given.filter((number) => isOneOf(scenarios, number)) : [];
  if (!isJsonList(given) || chosen.length < given.length) {
    throw new Error(`presentIn must be a list of ${document.stage}'s scenarios: ${scenarios.join(", ")}.`);
  }
  if (!chosen.includes(document.scenario)) {
    throw new Error(`The mod was opened from scenario ${document.scenario}: it is always present in it.`);
  }
  return withOtherScenarios(document, chosen);
}

/** Why the mod cannot be exported yet. Null when it can. */
export function blockerText(blocker: ModPatchBlocker | null): string | null {
  switch (blocker?.kind) {
    case undefined:
      return null;
    case "versions":
      return "The game's and the recomp's versions are not known: the install folder must be chosen in the editor's Parameters.";
    case "details":
      return "The mod needs a name and an author (set_details).";
    case "bananaLines":
      return `These NPCs give a banana but say nothing: ${blocker.labels.join(", ")}.`;
    case "unknownCodes":
      return `These have a text with a [[…]] mark that is not a code of the game: ${blocker.labels.join(", ")}.`;
    case "appearsThenDisappears":
      return `These appear then disappear in their scripts: ${blocker.labels.join(", ")}.`;
  }
}
