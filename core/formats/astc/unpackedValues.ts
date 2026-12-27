/**
 * What the packed numbers of an ASTC picture are worth: a colour from 0 to 255, or a weight from 0 to 64.
 *
 * A number that is only plain bits is spread over the whole range, by repeating its bits. The value of the others comes
 * from two tables of the format.
 */

import { bit } from "./bits.ts";
import { encodingOf, type PackedNumber } from "./packedNumbers.ts";

/**
 * How to compute a value from its plain bits and its part. `factor` multiplies the part.
 *
 * `bits` says which plain bits are added, from the highest: "b" is the second plain bit, "c" is the third, and so on.
 * The first plain bit is not in the pattern: it turns the result over.
 */
interface ValueRule {
  readonly bits: string;
  readonly factor: number;
}

/** The rules of the colours. The position in each list is the number of plain bits, minus one. */
const COLOUR_RULES: Readonly<Record<"trit" | "quint", readonly ValueRule[]>> = {
  trit: [
    { bits: "000000000", factor: 204 },
    { bits: "b000b0bb0", factor: 93 },
    { bits: "cb000cbcb", factor: 44 },
    { bits: "dcb000dcb", factor: 22 },
    { bits: "edcb000ed", factor: 11 },
    { bits: "fedcb000f", factor: 5 },
  ],
  quint: [
    { bits: "000000000", factor: 113 },
    { bits: "b0000bb00", factor: 54 },
    { bits: "cb0000cbc", factor: 26 },
    { bits: "dcb0000dc", factor: 13 },
    { bits: "edcb0000e", factor: 6 },
  ],
};

/** The rules of the weights, in the same way. */
const WEIGHT_RULES: Readonly<Record<"trit" | "quint", readonly ValueRule[]>> = {
  trit: [
    { bits: "0000000", factor: 50 },
    { bits: "b000b0b", factor: 23 },
    { bits: "cb000cb", factor: 11 },
  ],
  quint: [
    { bits: "0000000", factor: 28 },
    { bits: "b0000bb", factor: 13 },
  ],
};

/** The weights that have no plain bit. */
const PLAIN_WEIGHTS: Readonly<Record<"trit" | "quint", readonly number[]>> = { trit: [0, 32, 63], quint: [0, 16, 32, 47, 63] };

/** The number that a pattern gives with these plain bits. */
function patternValue(pattern: string, plainBits: number): number {
  let value = 0;
  for (const letter of pattern) {
    const index = letter.charCodeAt(0) - "a".charCodeAt(0);
    value = (value << 1) | (letter === "0" ? 0 : bit(plainBits, index));
  }
  return value;
}

/** Applies a rule. The result has two bits less than the pattern. */
function ruleValue({ bits, factor }: ValueRule, { high, low }: PackedNumber): number {
  const flip = bit(low, 0) === 1 ? (1 << bits.length) - 1 : 0;
  const value = (high * factor + patternValue(bits, low)) ^ flip;
  const topBit = 1 << (bits.length - 2);
  return (flip & topBit) | (value >> 2);
}

/** Spreads `count` bits over `target` bits, by repeating them. */
function repeatBits(value: number, count: number, target: number): number {
  if (count === 0) {
    return 0;
  }
  let result = 0;
  for (let shift = target - count; shift > -count; shift -= count) {
    result |= shift >= 0 ? value << shift : value >> -shift;
  }
  return result;
}

/** A number of a colour, from 0 to 255. */
export function colourValue(number: PackedNumber, range: number): number {
  const { part, bits } = encodingOf(range);
  const rule = part === "none" ? undefined : COLOUR_RULES[part][bits - 1];
  return rule === undefined ? repeatBits(number.low, bits, 8) : ruleValue(rule, number) & 0xff;
}

/** A weight, from 0 to 64. */
export function weightValue(number: PackedNumber, range: number): number {
  const { part, bits } = encodingOf(range);
  let value: number;
  if (part === "none") {
    value = repeatBits(number.low, bits, 6);
  } else {
    const rule = WEIGHT_RULES[part][bits - 1];
    value = rule === undefined ? (PLAIN_WEIGHTS[part][number.high] ?? 0) : ruleValue(rule, number);
  }
  // There is no weight 33 before this step: the last weight must be 64, and not 63.
  return value > 32 ? value + 1 : value;
}
