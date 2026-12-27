/**
 * Reads a picture that is compressed in the BC1 format, also called DXT1. A few models of the game have such colours.
 *
 * A block has two colours of 16 bits, then a number of 2 bits for each pixel, which chooses one of four colours. The
 * two other colours are mixes of the first two. When the first colour is not greater than the second, the last colour
 * is transparent.
 */

import { type Colour, drawSmallBlocks } from "./smallBlocks.ts";

/** What a colour of a block takes of each of its two colours: "2 of the first and 1 of the second", for example. */
interface Mix {
  readonly ofFirst: number;
  readonly ofSecond: number;
}

/** Reads a colour of 16 bits: 5 for red, 6 for green and 5 for blue. */
function readColour(value: number): Colour {
  const red = value >> 11;
  const green = (value >> 5) & 0b111111;
  const blue = value & 0b11111;
  return [(red << 3) | (red >> 2), (green << 2) | (green >> 4), (blue << 3) | (blue >> 2), 255];
}

function mixed(first: Colour, second: Colour, { ofFirst, ofSecond }: Mix): Colour {
  const mix = (channel: 0 | 1 | 2): number => Math.round((first[channel] * ofFirst + second[channel] * ofSecond) / (ofFirst + ofSecond));
  return [mix(0), mix(1), mix(2), 255];
}

/** The four colours of a block. */
export function bc1Palette(firstValue: number, secondValue: number): readonly Colour[] {
  const first = readColour(firstValue);
  const second = readColour(secondValue);
  return firstValue > secondValue
    ? [first, second, mixed(first, second, { ofFirst: 2, ofSecond: 1 }), mixed(first, second, { ofFirst: 1, ofSecond: 2 })]
    : [first, second, mixed(first, second, { ofFirst: 1, ofSecond: 1 }), [0, 0, 0, 0]];
}

/** Reads a picture. It gives 4 bytes for each pixel (red, green, blue and opacity), row by row. */
export function decodeBc1(blocks: Uint8Array, width: number, height: number): Uint8Array {
  return drawSmallBlocks("BC1", blocks, width, height, (block) => {
    const palette = bc1Palette(block.getUint16(0, true), block.getUint16(2, true));
    const choices = block.getUint32(4, true);
    return (pixel) => palette[(choices >> (2 * pixel)) & 0b11] ?? [0, 0, 0, 0];
  });
}
