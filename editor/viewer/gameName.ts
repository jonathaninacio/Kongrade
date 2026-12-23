/**
 * A name that the game shows for something of a mod, one line in every language of the game (the texts themselves:
 * editor/viewer/gameTexts.ts): a banana's, in the banana collection (bananaName.ts), a checkpoint's, on the map
 * (checkpointName.ts). A copy of a game banana or checkpoint starts with the names the game gives that one: its message
 * "<its Id>_<key>" in the names of its map, "Glossary/LevelMsg/Develop/<map>/<messages>".
 */

import { GAME_LANGUAGES, importedInto, readLanguageTexts, withLanguageText, type GameLanguage, type LanguageTexts, type TextOwner, type TextOwnerKind, type TextShape } from "./gameTexts.ts";

export interface GameName {
  /** The name in each language (a language without its name: empty, to fill). */
  readonly texts: LanguageTexts;
}

/** What has names: which of its map's message files holds them, and how they are kept and shown. */
export interface GameNameKind {
  /** The placement's field that holds the name. */
  readonly field: "bananaName" | "checkpointName";
  /** The units (the game's object kinds) named this way. */
  readonly units: ReadonlySet<string>;
  /** The message file of a map's names. */
  readonly messages: string;
  /** The keys its message may have, the usual one first: that one is its key in the file of texts. */
  readonly keys: readonly [string, ...string[]];
  readonly shape: TextShape;
  /** In the file of texts: what starts it, and what the name is. */
  readonly owner: TextOwnerKind;
  readonly about: string;
  /** What to say of an element that has no such name. */
  readonly noName: string;
}

/** A new name for a copy: the names the game gives the original (`gameTexts`: by language, by key). */
export function newGameName(kind: GameNameKind, gameTexts: Readonly<Partial<Record<GameLanguage, Readonly<Record<string, string>>>>>): GameName {
  const texts: Partial<Record<GameLanguage, string>> = {};
  for (const language of GAME_LANGUAGES) {
    const found = kind.keys.map((key) => gameTexts[language]?.[key]).find((text) => text !== undefined);
    if (found !== undefined) {
      texts[language] = found;
    }
  }
  return { texts };
}

/** The name changed in one language (an empty text removes it). */
export function withGameNameText(name: GameName, language: GameLanguage, value: string): GameName {
  return { texts: withLanguageText(name.texts, language, value) };
}

/** A name as the file of texts shows it. */
export function gameNameOwner(kind: GameNameKind, id: string, label: string, name: GameName): TextOwner {
  return { kind: kind.owner, id, label, texts: [{ key: kind.keys[0], about: kind.about, shape: kind.shape, texts: name.texts }] };
}

/** A name with the texts of an imported file put in (see editor/viewer/gameTexts.ts `importedInto`). */
export function withGameNameImported(
  kind: GameNameKind,
  name: GameName,
  imported: ReadonlyMap<string, Partial<Record<GameLanguage, string>>> | undefined,
): { name: GameName; changed: number; refused: number } {
  const result = importedInto(name.texts, imported?.get(kind.keys[0]), kind.shape);
  return { name: result.changed === 0 ? name : { texts: result.texts }, changed: result.changed, refused: result.refused };
}

/** A name from parsed JSON (a session file); throws with the faulty field's path. */
export function readGameName(value: unknown, where: string): GameName {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where} must be an object.`);
  }
  return { texts: readLanguageTexts((value as Record<string, unknown>)["texts"]) };
}
