/**
 * The fields for the texts of the game, with the number of characters that they have and that they can have.
 */

import type { GameLanguage, TextsByLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { CONVERSATION_SHAPE } from "../../viewer/texts/dialogue/dialogueLines.ts";
import { DEFAULT_LANGUAGE } from "../../viewer/texts/languages.ts";
import { clipLine, fitsShape, visibleLength } from "../../viewer/texts/textShape.ts";
import { text } from "../strings.ts";

/**
 * The text to show in grey while a language has none: the one of the default language, or else the first one there is.
 */
export function hintOf(texts: TextsByLanguage): string {
  return texts[DEFAULT_LANGUAGE] ?? Object.values(texts)[0] ?? "";
}

export interface LineField {
  readonly field: HTMLInputElement;
  /** The field, then its count of characters. */
  readonly row: HTMLElement;
}

export interface LineFieldOptions {
  readonly value: string;
  readonly hint: string;
  /** The most characters that the player can see. The marks such as [[Color]] do not count. */
  readonly limit: number;
  /** Tells a screen reader what the field is for. */
  readonly about: string;
  readonly done: () => void;
}

/**
 * A field for one line of text. What is typed or pasted past the limit is cut. A text of an older session can already
 * be too long: it is kept, but it cannot grow. Its count is then red.
 */
export function lineField({ value, hint, limit, about, done }: LineFieldOptions): LineField {
  const field = makeElement("input", "", "dialogue-text");
  field.type = "text";
  field.spellcheck = false;
  field.value = value;
  field.placeholder = hint;
  field.setAttribute("aria-label", about);
  const count = makeElement("span", "", "dialogue-count");
  const showCount = (): void => {
    const length = visibleLength(field.value);
    count.textContent = text.dialogue.count(length, limit);
    count.classList.toggle("over", length > limit);
  };
  let before = value;
  field.addEventListener("input", () => {
    cutAtCaret(field, Math.max(limit, visibleLength(before)));
    before = field.value;
    showCount();
  });
  field.addEventListener("change", done);
  showCount();
  const row = makeElement("div", "", "dialogue-line-row");
  row.append(field, count);
  return { field, row };
}

/** Cuts what was just typed until the text has `longest` visible characters. The text after the caret stays whole. */
function cutAtCaret(field: HTMLInputElement, longest: number): void {
  if (visibleLength(field.value) <= longest) {
    return;
  }
  const caret = field.selectionStart ?? field.value.length;
  const after = field.value.slice(caret);
  const kept = clipLine(field.value.slice(0, caret), Math.max(0, longest - visibleLength(after)));
  field.value = kept + after;
  field.setSelectionRange(kept.length, kept.length);
}

export interface ConversationFieldOptions {
  readonly value: string;
  readonly hint: string;
  readonly language: GameLanguage;
  readonly about: string;
  readonly done: (value: string) => void;
}

/** The field for a conversation. An empty line starts a new page. The count is red when the text is too long. */
export function conversationField({ value, hint, language, about, done }: ConversationFieldOptions): HTMLElement {
  const area = makeElement("textarea", "", "dialogue-conversation");
  area.rows = 7;
  area.spellcheck = false;
  area.value = value;
  area.placeholder = hint === "" ? text.dialogue.conversationEmpty : hint;
  area.setAttribute("aria-label", about);
  const count = makeElement("span", "", "dialogue-count");
  const showCount = (): void => {
    count.textContent = conversationCount(area.value, language);
    count.classList.toggle("over", area.value !== "" && !fitsShape(area.value, language, CONVERSATION_SHAPE));
  };
  area.addEventListener("input", showCount);
  // More than one empty line between two pages means the same as one.
  area.addEventListener("change", () => done(area.value.replace(/\n{3,}/g, "\n\n").trim()));
  showCount();
  const box = makeElement("div", "", "dialogue-conversation-box");
  box.append(area, count);
  return box;
}

/** How many pages the conversation has, and how long its longest line is. */
function conversationCount(value: string, language: GameLanguage): string {
  const pages = value === "" ? [] : value.split("\n\n");
  const lines = pages.flatMap((page) => page.split("\n"));
  const longest = Math.max(0, ...lines.map(visibleLength));
  return text.dialogue.conversationCount(pages.length, CONVERSATION_SHAPE.pages ?? 1, longest, CONVERSATION_SHAPE.length[language]);
}
