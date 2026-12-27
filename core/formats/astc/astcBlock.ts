/**
 * Reads one block of an ASTC picture. A block is 16 bytes, and gives the colours of a small rectangle of pixels.
 *
 * From its start, a block has its mode, the number of its parts, and its colours. Its weights start at its end. Each
 * pixel is a mix of the two colours of its part, by its weight.
 */

import { Bits, BLOCK_BITS } from "./bits.ts";
import { type ColourPair, readColourLayout, readColours, type Rgba } from "./blockColours.ts";
import { type BlockMode, readBlockMode } from "./blockMode.ts";
import { readPixelWeights, weightCount } from "./blockWeights.ts";
import { packedSize } from "./packedNumbers.ts";
import { partsOfBlock } from "./partitions.ts";

/** The pixels of a block that cannot be read are magenta. It is the usual colour of an error. */
const ERROR_COLOUR: Rgba = [255, 0, 255, 255];

const MAXIMUM_WEIGHTS = 64;
const MINIMUM_WEIGHT_BITS = 24;
const MAXIMUM_WEIGHT_BITS = 96;

/**
 * Reads a block. It gives 4 bytes for each pixel, row by row. `srgb`: the picture has the usual colours of a screen.
 */
export function decodeAstcBlock(block: Uint8Array, width: number, height: number, srgb: boolean): Uint8Array {
  const bits = new Bits(block);
  const plain = plainColour(bits);
  if (plain !== null) {
    return filled(width * height, plain);
  }
  const mode = readBlockMode(bits.read(0, 11));
  const parts = mode === null || !isValid(mode, width, height) ? null : readParts(bits, mode, width, height);
  if (mode === null || parts === null) {
    return filled(width * height, ERROR_COLOUR);
  }
  return mixColours(parts, readPixelWeights(block, mode, width, height), { width, height, srgb });
}

function filled(pixelCount: number, colour: Rgba): Uint8Array {
  const pixels = new Uint8Array(4 * pixelCount);
  for (let pixel = 0; pixel < pixelCount; pixel++) {
    pixels.set(colour, 4 * pixel);
  }
  return pixels;
}

/** The colour of a block that has only one. Null: the block has several. */
function plainColour(bits: Bits): Rgba | null {
  if (bits.read(0, 9) !== 0x1fc) {
    return null;
  }
  const isBright = bits.read(9, 1) === 1;
  const channel = (index: number): number => bits.read(64 + 16 * index, 16) >> 8;
  return isBright ? ERROR_COLOUR : [channel(0), channel(1), channel(2), channel(3)];
}

function isValid(mode: BlockMode, width: number, height: number): boolean {
  const count = weightCount(mode);
  const size = packedSize(count, mode.weightRange);
  return count <= MAXIMUM_WEIGHTS && size >= MINIMUM_WEIGHT_BITS && size <= MAXIMUM_WEIGHT_BITS && mode.weightsX <= width && mode.weightsY <= height;
}

/** The parts of a block, with their colours. */
interface Parts {
  readonly colours: readonly ColourPair[];
  /** The part of each pixel. */
  readonly partOfPixel: Uint8Array;
  /** The channel that has the weights of the second plane. Null: there is only one plane. */
  readonly secondPlaneChannel: number | null;
}

function readParts(bits: Bits, mode: BlockMode, width: number, height: number): Parts | null {
  const partCount = bits.read(11, 2) + 1;
  if (mode.twoPlanes && partCount === 4) {
    return null;
  }
  const weightStart = BLOCK_BITS - packedSize(weightCount(mode), mode.weightRange);
  const layout = readColourLayout(bits, partCount, weightStart);
  // The channel of the second plane is just before the weights, and before the last bits of the modes.
  const end = mode.twoPlanes ? layout.end - 2 : layout.end;
  const colours = readColours(bits, { ...layout, end });
  if (colours === null) {
    return null;
  }
  const partOfPixel = partsOfBlock(partCount === 1 ? 0 : bits.read(13, 10), partCount, width, height);
  return { colours, partOfPixel, secondPlaneChannel: mode.twoPlanes ? bits.read(end, 2) : null };
}

interface BlockFormat {
  readonly width: number;
  readonly height: number;
  readonly srgb: boolean;
}

function mixColours({ colours, partOfPixel, secondPlaneChannel }: Parts, planes: readonly Uint8Array[], { width, height, srgb }: BlockFormat): Uint8Array {
  const pixels = new Uint8Array(4 * width * height);
  for (let channel = 0; channel < 4; channel++) {
    const weights = planes[channel === secondPlaneChannel ? 1 : 0] ?? [];
    const firsts = colours.map(([first]) => wide(first[channel] ?? 0, srgb));
    const seconds = colours.map(([, second]) => wide(second[channel] ?? 0, srgb));
    for (let pixel = 0; pixel < width * height; pixel++) {
      const part = partOfPixel[pixel] ?? 0;
      const weight = weights[pixel] ?? 0;
      const mixed = (firsts[part] ?? 0) * (64 - weight) + (seconds[part] ?? 0) * weight;
      pixels[4 * pixel + channel] = (mixed + 32) >> 14;
    }
  }
  return pixels;
}

/** A number from 0 to 255 on 16 bits: the format mixes the colours with this precision. */
function wide(value: number, srgb: boolean): number {
  return (value << 8) | (srgb ? 0x80 : value);
}
