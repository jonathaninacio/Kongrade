/**
 * A name of the game, on one line: the name of a banana in the collection, or the name of a checkpoint on the map.
 *
 * The game keeps these names in the texts of each map: "Glossary/LevelMsg/Develop/<map>/<file>". The label of a name is
 * "<Id of the object>_<key>". A new copy starts with the name of its original.
 */

import type { GameLanguage, TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import type { JsonValue } from "../../../core/formats/json.ts";
import { fieldsOf } from "../../../core/formats/jsonReaders.ts";
import type { TextsOfGame } from "../characters/textsOfGame.ts";
import { readLanguageTexts, textsFrom, withLanguageText } from "./languageTexts.ts";
import type { FilledTexts, ImportCounts, TextOwner, TextOwnerKind } from "./textsFile/fileTexts.ts";
import { importedInto } from "./textsFile/importedTexts.ts";
import type { TextShape } from "./textShape.ts";

export type GameName = {
  readonly texts: TextsByLanguage;
};

/** A kind of name: which objects have it, and where the game keeps it. */
export interface GameNameKind {
  /** The field of an element of the mod that holds the name. */
  readonly field: "bananaName" | "checkpointName";
  /** The objects of the game that have such a name. */
  readonly units: ReadonlySet<string>;
  /** The file of the names, in the texts of a map. */
  readonly messages: string;
  /** The keys that the name can have in this file. The first one is also its key in a file of texts. */
  readonly keys: readonly [string, ...string[]];
  readonly shape: TextShape;
  /** How a file of texts shows the name. */
  readonly owner: TextOwnerKind;
  readonly about: string;
  /** What the editor says of an element that has no such name. */
  readonly noName: string;
}

/** The name of a new copy: the one that the game gives to the original. */
export function newGameName({ keys }: GameNameKind, gameTexts: TextsOfGame): GameName {
  return { texts: textsFrom((language) => keys.map((key) => gameTexts[language]?.[key]).find((text) => text !== undefined)) };
}

export function withGameNameText(name: GameName, language: GameLanguage, text: string): GameName {
  return { texts: withLanguageText(name.texts, language, text) };
}

/** The name as a file of texts shows it. */
export function gameNameOwner(kind: GameNameKind, id: string, label: string, name: GameName): TextOwner {
  return { kind: kind.owner, id, label, texts: [{ key: kind.keys[0], about: kind.about, shape: kind.shape, texts: name.texts }] };
}

/** The name with the texts of a file. */
export function withGameNameImported(kind: GameNameKind, name: GameName, imported: FilledTexts | undefined): ImportCounts & { readonly name: GameName } {
  const { texts, changed, refused } = importedInto(name.texts, imported?.get(kind.keys[0]), kind.shape);
  return { name: changed === 0 ? name : { texts }, changed, refused };
}

export function readGameName(value: JsonValue | undefined, where: string): GameName {
  return { texts: fieldsOf(value, where).read("texts", readLanguageTexts) };
}
