/**
 * The memory of a script in words: its effect stays, or it resets, when the sublayer is loaded again.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { text } from "../strings.ts";

/** A sentence with one of its words in a color. `className` gives the color. */
function markedWord(sentence: string, word: string, className: string): HTMLSpanElement {
  const span = makeElement("span");
  const at = sentence.indexOf(word);
  if (at < 0) {
    span.textContent = sentence;
    return span;
  }
  span.append(sentence.slice(0, at), makeElement("span", word, className), sentence.slice(at + word.length));
  return span;
}

/** "stays" and "resets" have a color each. */
export function memoryWords(remembered: boolean): HTMLSpanElement {
  const words = text.script;
  return remembered ? markedWord(words.remembered, words.rememberedWord, "memory-stays") : markedWord(words.everyVisit, words.everyVisitWord, "memory-resets");
}
