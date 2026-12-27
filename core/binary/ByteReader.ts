/**
 * Reads the numbers and the texts of a binary file.
 *
 * Each function checks that it stays inside the file. So a broken file gives a clear error, and never a wrong value.
 */

import type { Endianness } from "./ByteWriter.ts";

const textDecoder = new TextDecoder("utf-8", { fatal: true });

export class ByteReader {
  readonly bytes: Uint8Array;
  readonly endianness: Endianness;
  readonly #view: DataView;

  constructor(bytes: Uint8Array, endianness: Endianness = "little") {
    this.bytes = bytes;
    this.endianness = endianness;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get length(): number {
    return this.bytes.length;
  }

  readUint8(offset: number): number {
    this.#checkRange(offset, 1);
    return this.#view.getUint8(offset);
  }

  readUint16(offset: number): number {
    this.#checkRange(offset, 2);
    return this.#view.getUint16(offset, this.endianness === "little");
  }

  readUint32(offset: number): number {
    this.#checkRange(offset, 4);
    return this.#view.getUint32(offset, this.endianness === "little");
  }

  readInt32(offset: number): number {
    this.#checkRange(offset, 4);
    return this.#view.getInt32(offset, this.endianness === "little");
  }

  readFloat32(offset: number): number {
    this.#checkRange(offset, 4);
    return this.#view.getFloat32(offset, this.endianness === "little");
  }

  /** Reads a number of 8 bytes. It must be small enough to be exact. */
  readUint64(offset: number): number {
    this.#checkRange(offset, 8);
    const value = this.#view.getBigUint64(offset, this.endianness === "little");
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new RangeError(`The number at offset ${offset} is too large (${value}).`);
    }
    return Number(value);
  }

  /** Reads an offset of 8 bytes. It must be inside the data. */
  readOffset64(offset: number): number {
    const target = this.readUint64(offset);
    if (target >= this.bytes.length) {
      throw new RangeError(`The offset ${target} at offset ${offset} is past the end of the data (${this.bytes.length} bytes).`);
    }
    return target;
  }

  /** Returns a view (not a copy) of `count` bytes. */
  readBytes(offset: number, count: number): Uint8Array {
    this.#checkRange(offset, count);
    return this.bytes.subarray(offset, offset + count);
  }

  /** Reads a text in UTF-8 that ends with a zero. */
  readZeroTerminatedString(offset: number): string {
    this.#checkRange(offset, 1);
    const end = this.bytes.indexOf(0, offset);
    if (end < 0) {
      throw new RangeError(`The string at offset ${offset} has no ending zero byte.`);
    }
    return this.readText(offset, end - offset);
  }

  /** Reads a UTF-8 string of a known length, in bytes. */
  readText(offset: number, count: number): string {
    const bytes = this.readBytes(offset, count);
    try {
      return textDecoder.decode(bytes);
    } catch {
      throw new RangeError(`The string at offset ${offset} is not text (UTF-8).`);
    }
  }

  /** Reads a text of a known length, such as the signature "SARC" of a file. */
  readAscii(offset: number, count: number): string {
    return String.fromCharCode(...this.readBytes(offset, count));
  }

  #checkRange(offset: number, count: number): void {
    if (!Number.isInteger(offset) || offset < 0 || offset + count > this.bytes.length) {
      throw new RangeError(`Cannot read ${count} bytes at offset ${offset}: the data has ${this.bytes.length} bytes.`);
    }
  }
}
