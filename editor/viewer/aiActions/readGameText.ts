/**
 * Reads a text that the AI gives for the game, in one language.
 */

import { GAME_LANGUAGES, type GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { type JsonReader, oneOf, readText } from "../../../core/formats/jsonReaders.ts";
import { textCodeProblem } from "../../../core/formats/texts/gameTextCodes.ts";
import { balloonLines, balloonText } from "../texts/dialogue/dialogueLines.ts";
import { LANGUAGE_NAMES } from "../texts/languages.ts";
import { fitsShape, type TextShape } from "../texts/textShape.ts";

/** The AI gives its texts in one language at a time. */
export const readLanguage = oneOf(GAME_LANGUAGES);

/** The text as the window saves it. A text that is too long for its place in the game is refused. */
export function gameTextOf(language: GameLanguage, shape: TextShape): JsonReader<string> {
  return (value, where) => {
    const typed = readText(value, where).replace(/\r\n?/g, "\n");
    const text = shape.pages === undefined ? balloonText(...balloonLines(typed)) : typed.replace(/\n{3,}/g, "\n\n").trim();
    const problem = textCodeProblem(text);
    if (problem !== null) {
      throw new Error(`${where}: ${problem}`);
    }
    if (text !== "" && !fitsShape(text, language, shape)) {
      throw new Error(`${where} does not fit in ${LANGUAGE_NAMES[language]}: ${shapeText(shape, language)}.`);
    }
    return text;
  };
}

function shapeText({ lines, length, pages }: TextShape, language: GameLanguage): string {
  const page = `${lines} line(s) of at most ${length[language]} characters ([[…]] tokens not counted)`;
  return pages === undefined ? page : `at most ${pages} page(s), an empty line between two, each ${page}`;
}
