/**
 * Checks the codes of a text, for the texts that a mod brings.
 *
 * A code goes to the game as it is, and a wrong one could make the game read past the end of a text. A mod can come
 * from anyone. So a text can only have the codes that the texts of the game have, with parameters of the same shape.
 *
 * The table below comes from all the texts of the game, in its 17 languages. `tests/game/realTextCodes.test.ts` checks
 * it.
 */

import { type TextCode, type TextPart, textParts } from "./textCodes.ts";

/** The most parameters that a code can have. The longest code of the game has 184. */
const PARAMETERS_MAX = 256;
/** How much of a wrong code an error shows. */
const SHOWN_LENGTH = 40;

/** Whether the parameters of a code have the right shape. */
type Shape = (parameters: readonly number[]) => boolean;

const nothing: Shape = (parameters) => parameters.length === 0;
const anyNumbers = (count: number): Shape => (parameters) => parameters.length === count;
const oneNumber = (isRight: (number: number) => boolean): Shape => ([number, ...others]) => number !== undefined && others.length === 0 && isRight(number);
const oneOf = (...numbers: readonly number[]): Shape => oneNumber((number) => numbers.includes(number));
const between = (lowest: number, highest: number): Shape => oneNumber((number) => number >= lowest && number <= highest);
/** Some words, then some other numbers. */
const words = (count: number, numbersAfter = 0): Shape => (parameters) => numbersAfterWords(parameters, count) === numbersAfter;
/** Small characters above other ones, which say how to read them. */
const reading: Shape = ([coveredBytes = 0, ownBytes, ...characters]) =>
  coveredBytes >= 2 && coveredBytes % 2 === 0 && characters.length > 0 && ownBytes === 2 * characters.length && characters.every(isShown);

/** The group and the type of the code that puts small characters above other ones. */
const READING = { group: 0, type: 0 } as const;

interface KnownCodes {
  readonly group: number;
  readonly types: readonly number[];
  readonly shape: Shape;
}

const GAME_CODES: readonly KnownCodes[] = [
  // The look of the text.
  { group: READING.group, types: [READING.type], shape: reading },
  { group: 0, types: [1], shape: oneOf(0, 1, 0xffff) }, // the font
  { group: 0, types: [2], shape: between(0x19, 0x64) }, // the size, in percent
  { group: 0, types: [3], shape: oneOf(0, 1, 2, 3, 4, 0xffff) }, // the colour
  { group: 0, types: [4], shape: nothing }, // the next page
  { group: 1, types: [4], shape: between(0xcd00, 0xcdff) }, // a pause
  // A number of the game.
  { group: 10, types: [0], shape: words(1, 1) },
  { group: 10, types: [2], shape: nothing },
  // A name of the game.
  { group: 11, types: [0, 1, 2, 3, 7, ...numbersFrom(9, 24), ...numbersFrom(28, 33)], shape: words(3) },
  { group: 11, types: [26], shape: nothing },
  // An icon.
  { group: 12, types: [...numbersFrom(0, 15), ...numbersFrom(18, 39)], shape: between(0xe000, 0xe2ff) },
  // A button, for each kind of controller.
  { group: 13, types: [48, 49, 50], shape: words(5, 1) },
  { group: 13, types: [2, 32], shape: words(6, 2) },
  {
    group: 13,
    types: [
      0,
      1,
      3,
      5,
      6,
      7,
      ...numbersFrom(10, 13),
      15,
      16,
      ...numbersFrom(20, 26),
      28,
      30,
      31,
      33,
      34,
      ...numbersFrom(37, 43),
      45,
      46,
      ...numbersFrom(57, 60),
    ],
    shape: words(6),
  },
  { group: 14, types: [0], shape: words(1, 1) },
  { group: 15, types: numbersFrom(0, 5), shape: words(2) },
  { group: 16, types: [0, 1, 2, 4], shape: words(1, 1) },
  { group: 16, types: [3], shape: words(1, 2) },
  { group: 16, types: [5], shape: words(3) },
  // One of two forms of a word.
  { group: 50, types: [0, 1], shape: nothing },
  { group: 50, types: [2], shape: words(2) },
  { group: 201, types: [4, 12, 15], shape: nothing },
  { group: 201, types: [6], shape: words(3) },
  { group: 201, types: [7], shape: anyNumbers(4) },
  { group: 201, types: [11], shape: words(2) },
];

/** The groups of the codes that name something of the game, and the first one of all the others that do. */
const NAMING_GROUPS: readonly number[] = [10, 11];
const FIRST_OTHER_NAMING_GROUP = 13;

/** All the numbers from the first one to the last one. */
function numbersFrom(first: number, last: number): readonly number[] {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** Whether a number is a character that shows: not a control character, and not one half of a character. */
function isShown(number: number): boolean {
  const isControl = number < 0x20 || (number >= 0x7f && number <= 0x9f);
  const isHalf = number >= 0xd800 && number <= 0xdfff;
  return !isControl && !isHalf && number < 0xfffe;
}

/**
 * How many numbers there are after the words. A word is its length in bytes, then its characters. Null: a word goes
 * past the end.
 */
function numbersAfterWords(parameters: readonly number[], wordCount: number): number | null {
  let at = 0;
  for (let word = 0; word < wordCount; word++) {
    const bytes = parameters[at];
    if (bytes === undefined || bytes % 2 !== 0) {
      return null;
    }
    const end = at + 1 + bytes / 2;
    if (end > parameters.length || !parameters.slice(at + 1, end).every(isShown)) {
      return null;
    }
    at = end;
  }
  return parameters.length - at;
}

/** Whether a code is in the table of the game, with parameters of the right shape. */
export function isGameTextCode({ group, type, parameters }: TextCode): boolean {
  const known = GAME_CODES.filter((codes) => codes.group === group && codes.types.includes(type));
  return parameters.length <= PARAMETERS_MAX && known.some(({ shape }) => shape(parameters));
}

/**
 * Whether a code names something of the game, such as a number, a name or a button. Such a code can be well written and
 * still name something that the game does not have.
 */
export function namesGameData({ group }: TextCode): boolean {
  return NAMING_GROUPS.includes(group) || group >= FIRST_OTHER_NAMING_GROUP;
}

/** What is wrong with the codes of a text, in one sentence. Null when they are all right. */
export function textCodeProblem(text: string): string | null {
  const parts = textParts(text);
  for (const [index, part] of parts.entries()) {
    const problem = "plain" in part ? null : codeProblem(part.code, parts[index + 1]);
    if (problem !== null && "written" in part) {
      return `"${shortened(part.written)}" ${problem}`;
    }
  }
  return null;
}

/** What is wrong with a code. `next` is the part of the text that comes after it. */
function codeProblem(code: TextCode | null, next: TextPart | undefined): string | null {
  if (code === null || !isGameTextCode(code)) {
    return 'is not a code of the game\'s texts: only the game\'s own codes can be written between "[[" and "]]".';
  }
  if (code.group === READING.group && code.type === READING.type) {
    // It covers the characters that come right after it, on the same line.
    const line = next !== undefined && "plain" in next ? (next.plain.split("\n")[0] ?? "") : "";
    return line.length < (code.parameters[0] ?? 0) / 2 ? "covers more characters than the ones after it." : null;
  }
  return null;
}

function shortened(written: string): string {
  return written.length > SHOWN_LENGTH ? `${written.slice(0, SHOWN_LENGTH - 3)}…` : written;
}
