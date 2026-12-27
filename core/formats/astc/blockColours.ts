/**
 * The colours of a block of an ASTC picture. Each part of the block has two, and each pixel is a mix of the two.
 *
 * A mode says how the two colours of a part are written: with or without transparency, or the second one as a
 * difference with the first one. The modes of the bright pictures (HDR) are not read, because no ground texture of the
 * game uses them.
 */

import { type Bits, bitsOf } from "./bits.ts";
import { packedSize, RANGES, readPackedNumbers } from "./packedNumbers.ts";
import { colourValue } from "./unpackedValues.ts";

/** Red, green, blue and opacity, from 0 to 255. */
export type Rgba = readonly [number, number, number, number];
export type ColourPair = readonly [Rgba, Rgba];

const OPAQUE = 255;
/** The most numbers that the colours of a block can have. */
const MAXIMUM_NUMBERS = 18;
/** The format does not write a colour with fewer values than this. */
const SMALLEST_RANGE = 6;

/** Where the colours are in a block, and their modes. */
export interface ColourLayout {
  readonly modes: readonly number[];
  readonly start: number;
  readonly end: number;
}

/** The modes and the place of the colours. The colours end at `end`, or before when the modes need more bits there. */
export function readColourLayout(bits: Bits, partCount: number, end: number): ColourLayout {
  if (partCount === 1) {
    return { modes: [bits.read(13, 4)], start: 17, end };
  }
  const start = 29;
  const firstBits = bits.read(23, 6);
  const kind = bitsOf(firstBits, 0, 2);
  if (kind === 0) {
    return { modes: Array.from({ length: partCount }, () => bitsOf(firstBits, 2, 4)), start, end };
  }
  // The modes do not fit in their 6 bits. The others are just before the weights.
  const extraBits = 3 * partCount - 4;
  const all = firstBits | (bits.read(end - extraBits, extraBits) << 6);
  const modes = Array.from({ length: partCount }, (_, part) => {
    const family = bitsOf(all, 2 + part, 1) + kind - 1;
    return (family << 2) | bitsOf(all, 2 + partCount + 2 * part, 2);
  });
  return { modes, start, end: end - extraBits };
}

function numberCount(mode: number): number {
  return 2 * ((mode >> 2) + 1);
}

/** The two colours of each part. Null: the block is not valid, or it has a mode that is not read. */
export function readColours(bits: Bits, { modes, start, end }: ColourLayout): ColourPair[] | null {
  const count = modes.reduce((sum, mode) => sum + numberCount(mode), 0);
  // The numbers have as many values as the place allows.
  const range = RANGES.findLast((candidate) => packedSize(count, candidate) <= end - start);
  if (count > MAXIMUM_NUMBERS || range === undefined || range < SMALLEST_RANGE) {
    return null;
  }
  const numbers = readPackedNumbers(bits, start, count, range).map((number) => colourValue(number, range));
  const pairs: ColourPair[] = [];
  let next = 0;
  for (const mode of modes) {
    const pair = colourPair(mode, numbers.slice(next, next + numberCount(mode)));
    if (pair === null) {
      return null;
    }
    pairs.push(pair);
    next += numberCount(mode);
  }
  return pairs;
}

/** The two colours that the numbers of a part give, in its mode. */
function colourPair(mode: number, numbers: readonly number[]): ColourPair | null {
  // The numbers have no name in the format, because each mode uses them in its own way.
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = OPAQUE, h = OPAQUE] = numbers;
  switch (mode) {
    case 0:
      return [grey(a, OPAQUE), grey(b, OPAQUE)];
    case 1:
      return greyWithDifference(a, b);
    case 4:
      return [grey(a, c), grey(b, d)];
    case 5:
      return greyAndOpacityWithDifference(a, b, c, d);
    case 6:
      return [darker([a, b, c], d, OPAQUE), [a, b, c, OPAQUE]];
    case 10:
      return [darker([a, b, c], d, e), [a, b, c, f]];
    case 8:
    case 12:
      return twoColours([a, c, e, g], [b, d, f, h]);
    case 9:
      return colourWithDifference([a, c, e], [b, d, f], null);
    case 13:
      return colourWithDifference([a, c, e], [b, d, f], [g, h]);
    default:
      return null;
  }
}

function grey(level: number, opacity: number): Rgba {
  return [level, level, level, opacity];
}

function darker([red, green, blue]: readonly [number, number, number], factor: number, opacity: number): Rgba {
  return [(red * factor) >> 8, (green * factor) >> 8, (blue * factor) >> 8, opacity];
}

function limited(value: number): number {
  return Math.min(255, Math.max(0, value));
}

function greyWithDifference(a: number, b: number): ColourPair {
  const first = (a >> 2) | (b & 0xc0);
  return [grey(first, OPAQUE), grey(Math.min(255, first + (b & 0x3f)), OPAQUE)];
}

function greyAndOpacityWithDifference(a: number, b: number, c: number, d: number): ColourPair {
  const [level, levelChange] = baseAndDifference(a, b);
  const [opacity, opacityChange] = baseAndDifference(c, d);
  return [grey(level, opacity), grey(limited(level + levelChange), limited(opacity + opacityChange))];
}

/**
 * Two numbers that are a value and a small difference, from -32 to 31. The top bit of `second` belongs to the value.
 */
function baseAndDifference(first: number, second: number): readonly [number, number] {
  const difference = (second >> 1) & 0x3f;
  return [(first >> 1) | (second & 0x80), difference >= 0x20 ? difference - 0x40 : difference];
}

function brightness([red, green, blue]: readonly number[]): number {
  return (red ?? 0) + (green ?? 0) + (blue ?? 0);
}

/**
 * When the second colour is the darker one, the two are swapped, and their red and green are written with less detail.
 */
function twoColours(first: Rgba, second: Rgba): ColourPair {
  return brightness(second) >= brightness(first) ? [first, second] : [towardsBlue(second), towardsBlue(first)];
}

function towardsBlue([red, green, blue, opacity]: Rgba): Rgba {
  return [(red + blue) >> 1, (green + blue) >> 1, blue, opacity];
}

type ThreeNumbers = readonly [number, number, number];

/** The second colour is the first one plus a difference. `opacities` is null when the colours are opaque. */
function colourWithDifference(firsts: ThreeNumbers, seconds: ThreeNumbers, opacities: readonly [number, number] | null): ColourPair {
  const [red, redChange] = baseAndDifference(firsts[0], seconds[0]);
  const [green, greenChange] = baseAndDifference(firsts[1], seconds[1]);
  const [blue, blueChange] = baseAndDifference(firsts[2], seconds[2]);
  const [opacity, opacityChange] = opacities === null ? [OPAQUE, 0] : baseAndDifference(...opacities);
  const base: Rgba = [red, green, blue, opacity];
  const changed: Rgba = [limited(red + redChange), limited(green + greenChange), limited(blue + blueChange), limited(opacity + opacityChange)];
  return redChange + greenChange + blueChange >= 0 ? [base, changed] : [towardsBlue(changed), towardsBlue(base)];
}
