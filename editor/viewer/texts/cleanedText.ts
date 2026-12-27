/**
 * Cleans a text that comes from a file: a person or an AI wrote it.
 *
 * The extra spaces and the empty lines go away, and each sentence starts with a capital letter. A second line is not
 * always a new sentence, so it does not get one by itself. No capital letter is ever made small, because German nouns
 * need theirs. The codes of the text stay as they are.
 */

import { textParts } from "../../../core/formats/texts/textCodes.ts";
import { withoutUnsafeCharacters } from "../../../core/formats/unsafeCharacters.ts";

/**
 * Where a character is in its sentence. "ended": the sentence has its last mark, but a space must come before the next
 * one.
 */
type PlaceInSentence = "start" | "inside" | "ended";

/** The marks that end a sentence, with the wide ones of Chinese and Japanese. */
const SENTENCE_END = /[.!?！？。]/u;
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const SPACE = /\s/u;

export function cleanedText(text: string): string {
  let place: PlaceInSentence = "start";
  const withCapitals = (plain: string): string => {
    const characters = [...plain];
    const written = characters.map((character, index) => {
      const isFirstLetter = place === "start" && LETTER_OR_DIGIT.test(character);
      place = placeAfter(place, characters, index);
      return isFirstLetter ? capitalOf(character) : character;
    });
    return written.join("");
  };
  const parts = textParts(withoutExtraSpaces(withoutUnsafeCharacters(text)));
  return parts.map((part) => ("code" in part ? part.written : withCapitals(part.plain))).join("");
}

function withoutExtraSpaces(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/[ \t]+/g, " ").trim());
  return lines.filter((line) => line !== "").join("\n");
}

/** Where the character after this one is. */
function placeAfter(place: PlaceInSentence, characters: readonly string[], index: number): PlaceInSentence {
  const character = characters[index] ?? "";
  if (LETTER_OR_DIGIT.test(character)) {
    return "inside";
  }
  if (place === "ended" && SPACE.test(character)) {
    return "start";
  }
  return place === "inside" && endsSentence(characters, index) ? "ended" : place;
}

/** Three points in a row are a pause, not an end. */
function endsSentence(characters: readonly string[], index: number): boolean {
  const isPause = characters[index] === "." && (characters[index - 1] === "." || characters[index + 1] === ".");
  return SENTENCE_END.test(characters[index] ?? "") && !isPause;
}

/** The capital of some letters is two letters, such as "SS" for "ß". They stay as they are. */
function capitalOf(letter: string): string {
  const capital = letter.toUpperCase();
  return [...capital].length === 1 ? capital : letter;
}
