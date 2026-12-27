/**
 * Reads the texts that a player or a user sees: the name of a mod, of a banana, of a checkpoint.
 */

import type { JsonObject, JsonValue } from "../../formats/json.ts";
import { requireJsonObject } from "../../formats/readJson.ts";
import { textCodeProblem } from "../../formats/texts/gameTextCodes.ts";
import { unsafeNameCharacter } from "../../formats/unsafeCharacters.ts";
import { isOneOf } from "../../lists.ts";
import type { GameNameTexts } from "../bnzonTypes.ts";
import { GAME_LANGUAGES, type GameLanguage, type TextsByLanguage } from "../gameLanguages.ts";
import { GAME_TEXT_MAX } from "./patchLimits.ts";
import { ifGiven, requireText } from "./readField.ts";

/**
 * A name that the game shows: no control character, and 256 characters at most. Its codes ("[[…]]") are counted. The
 * longest name of the game itself has 166 characters with them.
 */
const GAME_NAME_PATTERN = /^[^\u0000-\u001f\u007f]{1,256}$/;

/** Checks a name that the apps show on one line. No character can hide, or make the name look like another one. */
export function checkShownName(name: string, where: string, longest: number): string {
  if (name.length > longest) {
    throw new Error(`${where} has ${name.length} characters; ${longest} at most.`);
  }
  const unsafe = unsafeNameCharacter(name);
  if (unsafe !== null) {
    throw new Error(`${where} holds a character that does not show or breaks the line (${unsafe}).`);
  }
  return name;
}

/** Checks the codes of a text that the game shows: it only knows its own (core/formats/texts/gameTextCodes.ts). */
export function checkTextCodes(text: string, where: string): void {
  if (text.length > GAME_TEXT_MAX) {
    throw new Error(`${where} has ${text.length} characters; ${GAME_TEXT_MAX} at most.`);
  }
  const problem = textCodeProblem(text);
  if (problem !== null) {
    throw new Error(`${where}: ${problem}`);
  }
}

/** A name that the game shows, given by the fields "name" and "names" of `object`. */
export function readGameName(object: JsonObject, where: string): GameNameTexts {
  const name = requireText(object, "name", where);
  checkGameName(name, `${where}.name`);
  const names = ifGiven(object, "names", (texts) =>
    readTextsByLanguage(texts, `${where}.names`, "an object of names by language code (\"EUfr\": \"…\")", (text, at) => checkGameName(text, at)),
  );
  return { name, names: names ?? null };
}

function checkGameName(name: string, where: string): void {
  if (!GAME_NAME_PATTERN.test(name)) {
    throw new Error(`${where} must be printable text of 1 to 256 characters.`);
  }
  checkTextCodes(name, where);
}

/** Texts by language code. `check` stops with an error when a text is not right. */
export function readTextsByLanguage(
  value: JsonValue,
  where: string,
  shape: string,
  check: (text: string, where: string, language: GameLanguage) => void,
): TextsByLanguage {
  const texts: Partial<Record<GameLanguage, string>> = {};
  for (const [language, text] of Object.entries(requireJsonObject(value, where, shape))) {
    if (!isOneOf(GAME_LANGUAGES, language)) {
      throw new Error(`${where}: "${language}" is not a language of the game (${GAME_LANGUAGES.join(", ")}).`);
    }
    if (typeof text !== "string" || text.length === 0) {
      throw new Error(`${where}.${language} must be a text.`);
    }
    check(text, `${where}.${language}`, language);
    texts[language] = text;
  }
  return texts;
}
