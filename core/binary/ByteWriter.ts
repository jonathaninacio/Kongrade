/**
 * Builds a binary file. The bytes are added at the end, and the file grows. A value that is only known later can be
 * written afterwards, in a place that was kept for it (`reserve`).
 */

/** The first size of the buffer, in bytes. It doubles each time it is full. */
const INITIAL_CAPACITY = 64 * 1024;

export type Endianness = "little" | "big";

export class ByteWriter {
  readonly endianness: Endianness;
  #buffer: Uint8Array;
  #view: DataView;
  #length = 0;

  constructor(endianness: Endianness = "little") {
    this.endianness = endianness;
    this.#buffer = new Uint8Array(INITIAL_CAPACITY);
    this.#view = new DataView(this.#buffer.buffer);
  }

  /** The number of bytes written so far. It is also the offset of the next byte. */
  get size(): number {
    return this.#length;
  }

  /** Returns a copy of the written bytes. */
  toBytes(): Uint8Array {
    return this.#buffer.slice(0, this.#length);
  }

  /** Adds zeros until the size is a multiple of `alignment`. */
  alignTo(alignment: number): void {
    const remainder = this.#length % alignment;
    if (remainder !== 0) {
      this.writeZeros(alignment - remainder);
    }
  }

  writeZeros(count: number): void {
    this.#ensureCapacity(count);
    this.#buffer.fill(0, this.#length, this.#length + count);
    this.#length += count;
  }

  writeBytes(bytes: Uint8Array): void {
    this.#ensureCapacity(bytes.length);
    this.#buffer.set(bytes, this.#length);
    this.#length += bytes.length;
  }

  writeUint8(value: number): void {
    this.#ensureCapacity(1);
    this.#view.setUint8(this.#length, value);
    this.#length += 1;
  }

  writeUint16(value: number): void {
    this.#ensureCapacity(2);
    this.#view.setUint16(this.#length, value, this.endianness === "little");
    this.#length += 2;
  }

  writeUint32(value: number): void {
    this.#ensureCapacity(4);
    this.#view.setUint32(this.#length, value, this.endianness === "little");
    this.#length += 4;
  }

  /** Appends zero bytes, and gives the offset of the first one. The functions below then fill them. */
  reserve(count: number): number {
    const offset = this.#length;
    this.writeZeros(count);
    return offset;
  }

  setUint8At(offset: number, value: number): void {
    this.#checkWritten(offset, 1);
    this.#view.setUint8(offset, value);
  }

  setUint16At(offset: number, value: number): void {
    this.#checkWritten(offset, 2);
    this.#view.setUint16(offset, value, this.endianness === "little");
  }

  setUint32At(offset: number, value: number): void {
    this.#checkWritten(offset, 4);
    this.#view.setUint32(offset, value, this.endianness === "little");
  }

  setInt32At(offset: number, value: number): void {
    this.#checkWritten(offset, 4);
    this.#view.setInt32(offset, value, this.endianness === "little");
  }

  setFloat32At(offset: number, value: number): void {
    this.#checkWritten(offset, 4);
    this.#view.setFloat32(offset, value, this.endianness === "little");
  }

  setUint64At(offset: number, value: number): void {
    this.#checkWritten(offset, 8);
    this.#view.setBigUint64(offset, BigInt(value), this.endianness === "little");
  }

  setBytesAt(offset: number, bytes: Uint8Array | readonly number[]): void {
    this.#checkWritten(offset, bytes.length);
    this.#buffer.set(bytes, offset);
  }

  #checkWritten(offset: number, count: number): void {
    if (offset < 0 || offset + count > this.#length) {
      throw new RangeError(`Cannot write ${count} bytes at offset ${offset}: the buffer has ${this.#length} bytes.`);
    }
  }

  #ensureCapacity(extraBytes: number): void {
    const needed = this.#length + extraBytes;
    if (needed <= this.#buffer.length) {
      return;
    }
    let capacity = this.#buffer.length;
    while (capacity < needed) {
      capacity *= 2;
    }
    const larger = new Uint8Array(capacity);
    larger.set(this.#buffer.subarray(0, this.#length));
    this.#buffer = larger;
    this.#view = new DataView(this.#buffer.buffer);
  }
}
