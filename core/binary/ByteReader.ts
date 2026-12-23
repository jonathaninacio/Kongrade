/**
 * Safe reading of numbers and strings in a byte array.
 *
 * Every read checks that it stays inside the data. A broken or truncated game file then gives a clear error, instead
 * of a wrong value that is only noticed much later.
 */

import type { Endianness } from "./ByteWriter.ts";

const textDecoder = new TextDecoder("utf-8", { fatal: true });

export class ByteReader {
  readonly bytes: Uint8Array;
  readonly endianness: Endianness;
  private readonly view: DataView;

  constructor(bytes: Uint8Array, endianness: Endianness = "little") {
    this.bytes = bytes;
    this.endianness = endianness;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get length(): number {
    return this.bytes.length;
  }

  readUint8(offset: number): number {
    this.checkRange(offset, 1);
    return this.view.getUint8(offset);
  }

  readUint16(offset: number): number {
    this.checkRange(offset, 2);
    return this.view.getUint16(offset, this.endianness === "little");
  }

  readUint32(offset: number): number {
    this.checkRange(offset, 4);
    return this.view.getUint32(offset, this.endianness === "little");
  }

  /** Returns a view (not a copy) of `count` bytes. */
  readBytes(offset: number, count: number): Uint8Array {
    this.checkRange(offset, count);
    return this.bytes.subarray(offset, offset + count);
  }

  /** Reads a UTF-8 string that ends with a zero byte. */
  readZeroTerminatedString(offset: number): string {
    this.checkRange(offset, 1);
    const end = this.bytes.indexOf(0, offset);
    if (end < 0) {
      throw new RangeError(`The string at offset ${offset} has no ending zero byte.`);
    }
    try {
      return textDecoder.decode(this.bytes.subarray(offset, end));
    } catch {
      throw new RangeError(`The string at offset ${offset} is not text (UTF-8).`);
    }
  }

  /** Reads ASCII text of a fixed length (for file signatures such as "SARC"). */
  readAscii(offset: number, count: number): string {
    return String.fromCharCode(...this.readBytes(offset, count));
  }

  private checkRange(offset: number, count: number): void {
    if (!Number.isInteger(offset) || offset < 0 || offset + count > this.bytes.length) {
      throw new RangeError(`Cannot read ${count} bytes at offset ${offset}: the data has ${this.bytes.length} bytes.`);
    }
  }
}
