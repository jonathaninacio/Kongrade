/**
 * Reads the bits of a block of an ASTC picture. Bit 0 is the lowest bit of the first byte.
 */

/** The size of a block, whatever its number of pixels. */
export const BLOCK_BYTES = 16;
export const BLOCK_BITS = 8 * BLOCK_BYTES;

export class Bits {
  readonly #bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.#bytes = bytes;
  }

  /** The number in the `count` bits from bit `start`. Past the end of the block, the bits are 0. */
  read(start: number, count: number): number {
    let value = 0;
    for (let index = 0; index < Math.min(count, BLOCK_BITS - start); index++) {
      const position = start + index;
      value |= bit(this.#bytes[position >> 3] ?? 0, position & 7) << index;
    }
    return value >>> 0;
  }
}

/** One bit of a number: 0 or 1. */
export function bit(value: number, index: number): number {
  return (value >> index) & 1;
}

/** The number in the `count` bits of `value` from bit `start`. */
export function bitsOf(value: number, start: number, count: number): number {
  return (value >>> start) & ((1 << count) - 1);
}

/** The bytes of a block with all their bits in the other order: the last bit comes first. */
export function reversedBlock(block: Uint8Array): Uint8Array {
  const reversed = new Uint8Array(BLOCK_BYTES);
  for (let index = 0; index < BLOCK_BYTES; index++) {
    reversed[index] = reversedByte(block[BLOCK_BYTES - 1 - index] ?? 0);
  }
  return reversed;
}

function reversedByte(value: number): number {
  let reversed = 0;
  for (let index = 0; index < 8; index++) {
    reversed |= bit(value, index) << (7 - index);
  }
  return reversed;
}
