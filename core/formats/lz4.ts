/**
 * Decompresses an LZ4 block. The program of the game is compressed this way.
 *
 * A block is a list of steps. A step has some new bytes, then it copies some bytes that were already written. Its first
 * byte has the two lengths, 4 bits each. A length of 15 goes on in the next bytes.
 */

const LONG_LENGTH = 15;
const FULL_BYTE = 255;
/** A copy has at least this many bytes. Its length is counted from there. */
const SHORTEST_COPY = 4;

/** Reads a block, from its start to its end. */
class BlockReader {
  readonly #block: Uint8Array;
  #place = 0;

  constructor(block: Uint8Array) {
    this.#block = block;
  }

  get isAtEnd(): boolean {
    return this.#place >= this.#block.length;
  }

  byte(): number {
    const byte = this.#block[this.#place] ?? 0;
    this.#place++;
    return byte;
  }

  bytes(count: number): Uint8Array {
    if (this.#place + count > this.#block.length) {
      throw new Error("This LZ4 block is broken: its literals go past its end.");
    }
    const bytes = this.#block.subarray(this.#place, this.#place + count);
    this.#place += count;
    return bytes;
  }

  /** The whole length, from its first 4 bits. */
  lengthFrom(firstBits: number): number {
    let length = firstBits;
    let last = firstBits === LONG_LENGTH ? FULL_BYTE : 0;
    while (last === FULL_BYTE && !this.isAtEnd) {
      last = this.byte();
      length += last;
    }
    return length;
  }
}

/** `size` is how many bytes the block has once it is decompressed. */
export function decompressLz4Block(block: Uint8Array, size: number): Uint8Array {
  const reader = new BlockReader(block);
  const output = new Uint8Array(size);
  let written = 0;
  while (!reader.isAtEnd) {
    const lengths = reader.byte();
    const added = reader.bytes(reader.lengthFrom(lengths >> 4));
    if (written + added.length > size) {
      throw new Error("This LZ4 block is broken: it gives more bytes than announced.");
    }
    output.set(added, written);
    written += added.length;
    // The last step has no copy.
    if (reader.isAtEnd) {
      break;
    }
    const distance = reader.byte() | (reader.byte() << 8);
    const copied = reader.lengthFrom(lengths & 0xf) + SHORTEST_COPY;
    if (distance === 0 || distance > written || written + copied > size) {
      throw new Error("This LZ4 block is broken: a copy goes outside what is read.");
    }
    // One byte at a time: a copy can go on with the bytes that it has just written.
    for (const end = written + copied; written < end; written++) {
      output[written] = output[written - distance] ?? 0;
    }
  }
  if (written !== size) {
    throw new Error(`This LZ4 block is broken: it gives ${written} bytes, not ${size}.`);
  }
  return output;
}
