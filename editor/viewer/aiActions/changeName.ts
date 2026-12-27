/**
 * Changes the name of a banana or of a checkpoint for the AI, as the Name tab does.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { ownFieldsOf, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { withPlacementName } from "../document/placementSettings.ts";
import { type GameName, type GameNameKind, withGameNameText } from "../texts/gameName.ts";
import { elementOf } from "./elements.ts";
import { gameTextOf, readLanguage } from "./readGameText.ts";

/** The name of an element that the user did not change yet. */
export interface UnchangedName {
  /** The kind of name that the element has. Null when it has none. */
  readonly kind: GameNameKind | null;
  /** Its name in the game. Null when it could not be read, or when the element already has a name of the mod. */
  readonly gameName: GameName | null;
}

export function withNameChanged(
  document: ModDocument,
  id: JsonValue | undefined,
  given: JsonObject,
  wanted: GameNameKind,
  { kind, gameName }: UnchangedName,
): ModDocument {
  const placement = elementOf(document, id);
  if (kind !== wanted) {
    throw new Error(`${placement.label} has no such name: ${wanted.noName}.`);
  }
  const current = placement[wanted.field] ?? gameName;
  if (current === null) {
    throw new Error(`The game's names of ${placement.label} could not be read.`);
  }
  const { read, readIfGiven } = ownFieldsOf(given);
  const isCleared = readIfGiven("clear", readYesOrNo) === true;
  const cleared: GameName = isCleared ? { texts: {} } : current;
  if (given["name"] === undefined) {
    return withPlacementName(document, placement.id, wanted, cleared);
  }
  const language = read("language", readLanguage);
  return withPlacementName(document, placement.id, wanted, withGameNameText(cleared, language, read("name", gameTextOf(language, wanted.shape))));
}
