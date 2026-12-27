/**
 * The small numbers in a block of an ASTC picture.
 *
 * The numbers of a block go from 0 to some limit, and the limit changes with the block. ASTC packs them tightly: a
 * number is some plain bits, and sometimes a part that goes from 0 to 2, or from 0 to 4. Five parts from 0 to 2 are
 * packed in 8 bits, and three parts from 0 to 4 in 7 bits. The format calls them trits and quints.
 */

import { bit, type Bits, bitsOf } from "./bits.ts";

/** How many values a number can have. A block has one of these. */
export const RANGES = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 192, 256] as const;

/** How the numbers of a range are written. */
export interface Encoding {
  /** The part that is not plain bits. */
  readonly part: "none" | "trit" | "quint";
  /** The number of plain bits. */
  readonly bits: number;
}

export function encodingOf(range: number): Encoding {
  if (range % 3 === 0) {
    return { part: "trit", bits: Math.log2(range / 3) };
  }
  if (range % 5 === 0) {
    return { part: "quint", bits: Math.log2(range / 5) };
  }
  return { part: "none", bits: Math.log2(range) };
}

/** How many bits `count` numbers of a range take. */
export function packedSize(count: number, range: number): number {
  const { part, bits } = encodingOf(range);
  const partBits = { none: 0, trit: Math.ceil((8 * count) / 5), quint: Math.ceil((7 * count) / 3) };
  return bits * count + partBits[part];
}

/** A number as it is read: its part from 0 to 2 or from 0 to 4, and its plain bits. */
export interface PackedNumber {
  readonly high: number;
  readonly low: number;
}

/** The trits and the quints come in groups. These are the bits of a group that follow each of its numbers. */
const TRIT_GROUP = [2, 2, 1, 2, 1];
const QUINT_GROUP = [3, 2, 2];

/** Reads `count` numbers of a range, from bit `start`. */
export function readPackedNumbers(bits: Bits, start: number, count: number, range: number): PackedNumber[] {
  const encoding = encodingOf(range);
  if (encoding.part === "none") {
    return Array.from({ length: count }, (_, index) => ({ high: 0, low: bits.read(start + index * encoding.bits, encoding.bits) }));
  }
  const [group, unpack] = encoding.part === "trit" ? [TRIT_GROUP, unpackTrits] : [QUINT_GROUP, unpackQuints];
  const numbers: PackedNumber[] = [];
  let position = start;
  while (numbers.length < count) {
    const lows: number[] = [];
    let packed = 0;
    let packedBits = 0;
    for (const size of group) {
      lows.push(bits.read(position, encoding.bits));
      packed |= bits.read(position + encoding.bits, size) << packedBits;
      packedBits += size;
      position += encoding.bits + size;
    }
    const highs = unpack(packed);
    for (let index = 0; index < lows.length; index++) {
      numbers.push({ high: highs[index] ?? 0, low: lows[index] ?? 0 });
    }
  }
  return numbers.slice(0, count);
}

/** The five trits that are in 8 bits. */
function unpackTrits(packed: number): number[] {
  if (bitsOf(packed, 2, 3) === 7) {
    return [...firstTrits((bitsOf(packed, 5, 3) << 2) | bitsOf(packed, 0, 2)), 2, 2];
  }
  const last = bitsOf(packed, 5, 2) === 3 ? [bit(packed, 7), 2] : [bitsOf(packed, 5, 2), bit(packed, 7)];
  return [...firstTrits(bitsOf(packed, 0, 5)), ...last];
}

/** The first three trits of a group, which are in 5 bits. */
function firstTrits(packed: number): number[] {
  if (bitsOf(packed, 0, 2) === 3) {
    return [(bit(packed, 3) << 1) | (bit(packed, 2) & ~bit(packed, 3)), bit(packed, 4), 2];
  }
  if (bitsOf(packed, 2, 2) === 3) {
    return [bitsOf(packed, 0, 2), 2, 2];
  }
  return [(bit(packed, 1) << 1) | (bit(packed, 0) & ~bit(packed, 1)), bitsOf(packed, 2, 2), bit(packed, 4)];
}

/** The three quints that are in 7 bits. */
function unpackQuints(packed: number): number[] {
  const isSpecial = bitsOf(packed, 1, 2) === 3;
  if (isSpecial && bitsOf(packed, 5, 2) === 0) {
    const first = bit(packed, 0);
    return [4, 4, (first << 2) | ((bit(packed, 4) & ~first) << 1) | (bit(packed, 3) & ~first)];
  }
  const firstTwo = isSpecial ? (bitsOf(packed, 3, 2) << 3) | (bitsOf(~packed, 5, 2) << 1) | bit(packed, 0) : bitsOf(packed, 0, 5);
  const last = isSpecial ? 4 : bitsOf(packed, 5, 2);
  return bitsOf(firstTwo, 0, 3) === 5 ? [bitsOf(firstTwo, 3, 2), 4, last] : [bitsOf(firstTwo, 0, 3), bitsOf(firstTwo, 3, 2), last];
}
