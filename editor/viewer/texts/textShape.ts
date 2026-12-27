/**
 * How long a text can be. Each kind of text has a shape: how many lines it can have, and how many characters fit in a
 * line. The limits are the longest texts of the game itself.
 *
 * The codes in a text ("[[…]]") change its colour or make a pause. They do not show, so they are not counted.
 */

import type { GameLanguage } from "../../../core/bnzon/gameLanguages.ts";
import { textCodeProblem } from "../../../core/formats/texts/gameTextCodes.ts";
import { textParts, withoutTextCodes } from "../../../core/formats/texts/textCodes.ts";

export interface TextShape {
  /** How many lines the text can have, or each of its pages. */
  readonly lines: number;
  /** How many characters fit in a line. */
  readonly length: Readonly<Record<GameLanguage, number>>;
  /** How many pages a conversation can have. The other texts have only one. */
  readonly pages?: number;
}

/** The game's code for a new page. The editor shows an empty line instead. */
export const PAGE_CODE = "[[0.4]]";
const PAGE_BREAK = "\n\n";
const PAGE_CODES = /\n*\[\[0\.4\]\]\n*/g;

export function withPageBreaks(text: string): string {
  return text.replace(PAGE_CODES, PAGE_BREAK);
}

export function withPageCodes(text: string): string {
  return text.replaceAll(PAGE_BREAK, `\n${PAGE_CODE}\n`);
}

/** How many characters of a line show. */
export function visibleLength(line: string): number {
  return [...withoutTextCodes(line)].length;
}

/** The start of a line that is too long. All its codes stay, so the next text keeps its colour. */
export function clipLine(line: string, length: number): string {
  let left = length;
  const kept = textParts(line).map((part) => {
    if ("code" in part) {
      return part.written;
    }
    const characters = [...part.plain].slice(0, left);
    left -= characters.length;
    return characters.join("");
  });
  return kept.join("");
}

/** Whether a text can be shown: it has no more than the lines of its shape, and all its codes are codes of the game. */
export function fitsShape(text: string, language: GameLanguage, shape: TextShape): boolean {
  const pages = shape.pages === undefined ? [text] : text.split(PAGE_BREAK);
  return pages.length <= (shape.pages ?? 1) && pages.every((page) => fitsPage(page, language, shape)) && textCodeProblem(text) === null;
}

function fitsPage(page: string, language: GameLanguage, shape: TextShape): boolean {
  const lines = page.split("\n");
  return lines.length <= shape.lines && lines.every((line) => visibleLength(line) <= shape.length[language]);
}
