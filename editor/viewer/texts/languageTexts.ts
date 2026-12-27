/**
 * One text of a mod, in the languages that have it. A language without the text is still to fill.
 */

import { GAME_LANGUAGES, type GameLanguage, type TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { isJsonObject, type JsonValue } from "../../../core/formats/json.ts";
import { isGameLanguage } from "./languages.ts";

/** The longest text that is read from a file, in characters. The texts of the game are far shorter. */
export const TEXT_MAX = 2000;

/** Asks for the text in each language, and keeps the ones that exist. */
export function textsFrom(textIn: (language: GameLanguage) => string | undefined): TextsByLanguage {
  return Object.fromEntries(
    GAME_LANGUAGES.flatMap((language) => {
      const text = textIn(language);
      return text === undefined ? [] : [[language, text]];
    }),
  );
}

/** The texts with a new one in a language. An empty text takes the language away. */
export function withLanguageText(texts: TextsByLanguage, language: GameLanguage, text: string): TextsByLanguage {
  if (text !== "") {
    return { ...texts, [language]: text };
  }
  const { [language]: _gone, ...others } = texts;
  return others;
}

/** The texts without the empty ones, as a patch writes them. */
export function filledTexts(texts: TextsByLanguage): Record<string, string> {
  return Object.fromEntries(Object.entries(texts).filter(([, text]) => text !== ""));
}

/** Reads the texts of a saved session. An unknown language and a text that is too long are left out. */
export function readLanguageTexts(value: JsonValue | undefined): TextsByLanguage {
  if (!isJsonObject(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value).filter(([language, text]) =>
    isGameLanguage(language) && typeof text === "string" && text.length <= TEXT_MAX));
}
