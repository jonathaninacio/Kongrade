/**
 * The codes a text of the game may hold (colours, sizes, pauses, icons, numbers put in the text), written "[[group.type]]"
 * or "[[group.type:parameters in hexadecimal]]" in a mod's texts.
 *
 * A code goes to the game as it is: its number tells the game what to do, its parameters what to read. A mod can come
 * from anyone, so a text only holds codes of the game, each with the shape the game gives it (measured over every
 * message of the 17 languages, tests/game/realTextCodes.test.ts): an unknown code, a wrong size or a text length that
 * goes past its end is refused, wherever the text comes from (a mod, a session, an imported file of texts, a field).
 */

/** The longest parameters of a code, in 16-bit units (the game's longest has 184). */
const PARAMETERS_MAX = 256;

/** A code as written in a text: "[[", what it holds, "]]". Never crosses another bracket, so it is found in one pass. */
const CODE = /\[\[([^[\]]*)\]\]/g;
const CODE_CONTENT = /^(\d{1,5})\.(\d{1,5})(?::((?:[0-9a-fA-F]{4})+))?$/;

export interface TextCode {
  readonly group: number;
  readonly type: number;
  readonly parameters: readonly number[];
}

/** A piece of a text: characters to show, or a code (`written`: as it is in the text). */
export type TextPart = { readonly plain: string } | { readonly written: string; readonly code: TextCode | null };

/** A text cut into its characters and its "[[…]]" marks (`code` null: the mark is not written as a code). */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const mark of text.matchAll(CODE)) {
    if (mark.index > from) {
      parts.push({ plain: text.slice(from, mark.index) });
    }
    const content = CODE_CONTENT.exec(mark[1] ?? "");
    parts.push({
      written: mark[0],
      code:
        content === null
          ? null
          : { group: Number(content[1]), type: Number(content[2]), parameters: (content[3]?.match(/.{4}/g) ?? []).map((unit) => Number.parseInt(unit, 16)) },
    });
    from = mark.index + mark[0].length;
  }
  if (from < text.length) {
    parts.push({ plain: text.slice(from) });
  }
  return parts;
}

/** The text without its "[[…]]" marks: what shows. */
export function withoutTextCodes(text: string): string {
  return text.replace(CODE, "");
}

/** A character a text inside a code may hold: no control character, no half of a character. */
function isShown(unit: number): boolean {
  return unit >= 0x20 && !(unit >= 0x7f && unit <= 0x9f) && !(unit >= 0xd800 && unit <= 0xdfff) && unit < 0xfffe;
}

/** How many units remain after `count` texts (each: its length in bytes, then its characters); null when one is cut short. */
function unitsAfterTexts(parameters: readonly number[], count: number): number | null {
  let at = 0;
  for (let index = 0; index < count; index++) {
    const bytes = parameters[at];
    if (bytes === undefined || bytes % 2 !== 0 || at + 1 + bytes / 2 > parameters.length) {
      return null;
    }
    if (!parameters.slice(at + 1, at + 1 + bytes / 2).every(isShown)) {
      return null;
    }
    at += 1 + bytes / 2;
  }
  return parameters.length - at;
}

type Shape = (parameters: readonly number[]) => boolean;

const nothing: Shape = (parameters) => parameters.length === 0;
const oneOf = (...values: readonly number[]): Shape => (parameters) => parameters.length === 1 && values.includes(parameters[0] ?? -1);
const from = (lowest: number, highest: number): Shape => (parameters) =>
  parameters.length === 1 && (parameters[0] ?? -1) >= lowest && (parameters[0] ?? -1) <= highest;
/** `texts` texts, then as many units as one of `after`. */
const texts = (count: number, ...after: readonly number[]): Shape => (parameters) => {
  const left = unitsAfterTexts(parameters, count);
  return left !== null && after.includes(left);
};
const units = (count: number): Shape => (parameters) => parameters.length === count;

/** The reading written over characters (furigana): the bytes it covers after it, its own length in bytes, its characters. */
const reading: Shape = (parameters) =>
  parameters.length > 2 && (parameters[0] ?? 0) >= 2 && (parameters[0] ?? 1) % 2 === 0 && parameters[1] === 2 * (parameters.length - 2) && parameters.slice(2).every(isShown);

/** Every code of the game: by group, the types and their parameters. */
const GAME_CODES: readonly { readonly group: number; readonly types: readonly number[]; readonly shape: Shape }[] = [
  { group: 0, types: [0], shape: reading },
  { group: 0, types: [1], shape: oneOf(0, 1, 0xffff) }, // font
  { group: 0, types: [2], shape: from(0x19, 0x64) }, // size, in percent
  { group: 0, types: [3], shape: oneOf(0, 1, 2, 3, 4, 0xffff) }, // colour
  { group: 0, types: [4], shape: nothing }, // next page
  { group: 1, types: [4], shape: from(0xcd00, 0xcdff) }, // pause
  { group: 10, types: [0], shape: texts(1, 1) }, // a number of the game
  { group: 10, types: [2], shape: nothing },
  { group: 11, types: [0, 1, 2, 3, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 28, 29, 30, 31, 32, 33], shape: texts(3, 0) }, // a name of the game
  { group: 11, types: [26], shape: nothing },
  { group: 12, types: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39], shape: from(0xe000, 0xe2ff) }, // icon
  { group: 13, types: [48, 49, 50], shape: texts(5, 1) }, // buttons, by controller
  { group: 13, types: [2, 32], shape: texts(6, 2) },
  { group: 13, types: [0, 1, 3, 5, 6, 7, 10, 11, 12, 13, 15, 16, 20, 21, 22, 23, 24, 25, 26, 28, 30, 31, 33, 34, 37, 38, 39, 40, 41, 42, 43, 45, 46, 57, 58, 59, 60], shape: texts(6, 0) },
  { group: 14, types: [0], shape: texts(1, 1) },
  { group: 15, types: [0, 1, 2, 3, 4, 5], shape: texts(2, 0) },
  { group: 16, types: [0, 1, 2, 4], shape: texts(1, 1) },
  { group: 16, types: [3], shape: texts(1, 2) },
  { group: 16, types: [5], shape: texts(3, 0) },
  { group: 50, types: [0, 1], shape: nothing },
  { group: 50, types: [2], shape: texts(2, 0) }, // two forms of a word
  { group: 201, types: [4, 12, 15], shape: nothing },
  { group: 201, types: [6], shape: texts(3, 0) },
  { group: 201, types: [7], shape: units(4) },
  { group: 201, types: [11], shape: texts(2, 0) },
];

/** Whether a code is one of the game's, with parameters of the shape the game gives it. */
export function isGameTextCode({ group, type, parameters }: TextCode): boolean {
  return parameters.length <= PARAMETERS_MAX && GAME_CODES.some((known) => known.group === group && known.types.includes(type) && known.shape(parameters));
}

/** The code as a text writes it, always the same way (small letters): to compare codes. */
export function writtenTextCode({ group, type, parameters }: TextCode): string {
  const hex = parameters.map((unit) => unit.toString(16).padStart(4, "0")).join("");
  return `[[${group}.${type}${hex === "" ? "" : `:${hex}`}]]`;
}

/**
 * Whether a code names something of the game (a number, a name, a button…): right in its shape, it could still name what
 * the game does not have. The patcher takes such a code only when the game's own texts hold the very same.
 */
export function namesGameData({ group }: TextCode): boolean {
  return group === 10 || group === 11 || group >= 13;
}

/** What is wrong with a text's codes, as the end of "…text"; null when each is one of the game's, in its right shape. */
export function textCodeProblem(text: string): string | null {
  const parts = textParts(text);
  for (const [index, part] of parts.entries()) {
    if ("plain" in part) {
      continue;
    }
    const shown = part.written.length > 40 ? `${part.written.slice(0, 37)}…` : part.written;
    if (part.code === null || !isGameTextCode(part.code)) {
      return `"${shown}" is not a code of the game's texts: only the game's own codes can be written between "[[" and "]]".`;
    }
    if (part.code.group === 0 && part.code.type === 0) {
      // The reading covers the characters right after it, on the same line.
      const next = parts[index + 1];
      const line = next !== undefined && "plain" in next ? (next.plain.split("\n")[0] ?? "") : "";
      if (line.length < (part.code.parameters[0] ?? 0) / 2) {
        return `"${shown}" covers more characters than the ones after it.`;
      }
    }
  }
  return null;
}
