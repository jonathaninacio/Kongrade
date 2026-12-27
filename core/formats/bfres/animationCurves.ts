/**
 * The curves of an animation of the game. A curve gives one number of a bone at each moment.
 *
 * The format has no public description of them. The meaning of the fields was found in the animation files of the game.
 */

import type { BfresBytes } from "./bfresFile.ts";
import { CURVE } from "./bfresLayout.ts";

/** A curve has keys. Between two keys, it is smooth. Two keys at the same frame make a jump. */
export interface BfresAnimationCurve {
  /**
   * The number that the curve moves. The scale of the bone is 4, 8 and 12, its translation 16, 20 and 24, and its
   * rotation is 32, 36, 40 and 44.
   */
  readonly target: number;
  /** For each key: its frame, its value, and how much the value changes in one frame. */
  readonly frames: Float32Array;
  readonly values: Float32Array;
  readonly slopes: Float32Array;
}

/** The bits that say how a curve is written. */
const FRAME_FORMAT = 0x0003;
const KEY_FORMAT = 0x000c;
const HAS_FRAME_SCALE = 0x0400;
const HAS_SCALED_KEYS = 0x0800;
/** All the curves have this bit. */
const ALWAYS = 0x4000;
const KNOWN_BITS = ALWAYS | HAS_SCALED_KEYS | HAS_FRAME_SCALE | KEY_FORMAT | FRAME_FORMAT;

/** The three ways to write a number. The bits of the curve give the position in this list. */
const FLOAT = 0;
const TWO_BYTES = 1;
interface NumberFormat {
  readonly size: number;
  readonly read: (file: BfresBytes, at: number) => number;
}
const NUMBER_FORMATS: readonly NumberFormat[] = [
  { size: 4, read: (file, at) => file.f32(at) },
  { size: 2, read: (file, at) => file.u16(at) },
  { size: 1, read: (file, at) => file.u8(at) },
];
/** Without a scale, a frame on 2 bytes counts in this part of a frame. */
const SHORT_FRAME = 1 / 32;

/** What a number of a curve becomes once it is read. */
interface Scaling {
  readonly factor: number;
  readonly start: number;
}
const NOT_SCALED: Scaling = { factor: 1, start: 0 };

/** Reads a curve. Null: some of its bits are not understood. Very few curves of the game are like this. */
export function readCurve(file: BfresBytes, curve: number): BfresAnimationCurve | null {
  const flags = file.u16(curve + CURVE.flags);
  const frameFormat = flags & FRAME_FORMAT;
  const keyFormat = (flags & KEY_FORMAT) >> 2;
  const frameNumbers = NUMBER_FORMATS[frameFormat];
  const keyNumbers = NUMBER_FORMATS[keyFormat];
  const hasScaledKeys = (flags & HAS_SCALED_KEYS) !== 0;
  const isKnown = (flags & ~KNOWN_BITS) === 0 && (flags & ALWAYS) !== 0 && hasScaledKeys === (keyFormat !== FLOAT);
  if (frameNumbers === undefined || keyNumbers === undefined || !isKnown) {
    return null;
  }
  const count = file.u16(curve + CURVE.keyCount);
  const usualScale = frameFormat === TWO_BYTES ? SHORT_FRAME : 1;
  const frameScale = (flags & HAS_FRAME_SCALE) !== 0 ? file.f32(curve + CURVE.frameScale) : usualScale;
  const frames = file.placeAt(curve + CURVE.frames);
  const keys = file.placeAt(curve + CURVE.keys);
  // The scaling of the slopes comes before the keys. The one of the values is in the curve.
  const slopeScaling = hasScaledKeys ? { factor: file.f32(keys), start: file.f32(keys + 4) } : NOT_SCALED;
  const valueScaling = hasScaledKeys ? { factor: file.f32(curve + CURVE.valueScale), start: file.f32(curve + CURVE.valueStart) } : NOT_SCALED;
  const firstKey = hasScaledKeys ? keys + 8 : keys;
  // Each key is a value and a slope.
  const keySize = 2 * keyNumbers.size;
  return {
    target: file.u32(curve + CURVE.target),
    frames: readNumbers(file, frameNumbers, { start: frames, step: frameNumbers.size, count }, { factor: frameScale, start: 0 }),
    values: readNumbers(file, keyNumbers, { start: firstKey, step: keySize, count }, valueScaling),
    slopes: readNumbers(file, keyNumbers, { start: firstKey + keyNumbers.size, step: keySize, count }, slopeScaling),
  };
}

/** Where numbers are in the file: the first one, and the distance from one to the next. */
interface NumberPlaces {
  readonly start: number;
  readonly step: number;
  readonly count: number;
}

function readNumbers(file: BfresBytes, { read }: NumberFormat, { start, step, count }: NumberPlaces, scaling: Scaling): Float32Array {
  const numbers = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    numbers[index] = scaling.start + scaling.factor * read(file, start + index * step);
  }
  return numbers;
}

/** The value of a curve at a frame. Before the first key and after the last one, it does not change. */
export function curveValueAt({ frames, values, slopes }: BfresAnimationCurve, frame: number): number {
  const next = keyAfter(frames, frame);
  if (frame <= (frames[0] ?? 0)) {
    return values[0] ?? 0;
  }
  if (next === frames.length) {
    return values.at(-1) ?? 0;
  }
  const previous = next - 1;
  const start = frames[previous] ?? 0;
  const length = (frames[next] ?? 0) - start;
  const t = (frame - start) / length;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * (values[previous] ?? 0) +
    (t3 - 2 * t2 + t) * length * (slopes[previous] ?? 0) +
    (-2 * t3 + 3 * t2) * (values[next] ?? 0) +
    (t3 - t2) * length * (slopes[next] ?? 0)
  );
}

/** The first key after a frame. It is the number of keys when there is none. */
function keyAfter(frames: Float32Array, frame: number): number {
  let low = 0;
  let high = frames.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((frames[middle] ?? 0) <= frame) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
