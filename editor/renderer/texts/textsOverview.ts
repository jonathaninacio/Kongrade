/**
 * The texts of an element in all the languages of the game, only to read them.
 */

import { GAME_LANGUAGES, type GameLanguage, type TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { LANGUAGE_NAMES } from "../../viewer/texts/languages.ts";
import { fitsShape, type TextShape } from "../../viewer/texts/textShape.ts";
import { text } from "../strings.ts";

export interface ShownTexts {
  readonly title: string;
  readonly texts: TextsByLanguage;
  /** How many pages, lines and characters the text can have. */
  readonly shape: TextShape;
}

/** Each text with the number of languages that have it, then one row for each language. */
export function textsOverview(shown: readonly ShownTexts[]): HTMLElement[] {
  return [
    makeElement("h2", text.dialogue.overview),
    ...shown.flatMap(({ title, texts, shape }) => {
      const filledCount = GAME_LANGUAGES.filter((language) => (texts[language] ?? "") !== "").length;
      const list = makeElement("dl", "", "dialogue-overview");
      list.append(...GAME_LANGUAGES.flatMap((language) => languageRow(language, texts[language] ?? "", shape)));
      return [makeElement("h3", `${title} · ${text.dialogue.filled(filledCount, GAME_LANGUAGES.length)}`), list];
    }),
  ];
}

/** The text is grey when it is missing, and red when it is too long. */
function languageRow(language: GameLanguage, value: string, shape: TextShape): HTMLElement[] {
  const isMissing = value === "";
  const cell = makeElement("dd", isMissing ? text.dialogue.missing : value);
  cell.classList.toggle("muted", isMissing);
  cell.classList.toggle("over", !isMissing && !fitsShape(value, language, shape));
  return [makeElement("dt", LANGUAGE_NAMES[language]), cell];
}
