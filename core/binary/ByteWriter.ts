/**
 * A growable byte buffer for building binary files.
 *
 * The game formats (SARC archives, BYML documents) are built in one pass: we append bytes, and sometimes we go back to
 * write a value at an offset that we only know later. This class keeps both operations simple and safe.
 */

/** The first size of the buffer, in bytes. It doubles when it is full, so the value only changes speed a little. */
const INITIAL_CAPACITY = 64 * 1024;

export type Endianness = "little" | "big";

export class ByteWriter {
  private readonly endianness: Endianness;
  private buffer: Uint8Array;
  private view: DataView;
  private length = 0;

  constructor(endianness: Endianness = "little") {
    this.endianness = endianness;
    this.buffer = new Uint8Array(INITIAL_CAPACITY);
    this.view = new DataView(this.buffer.buffer);
  }

  /** The number of bytes written so far. It is also the offset of the next byte. */
  get size(): number {
    return this.length;
  }

  /** Returns a copy of the written bytes. */
  toBytes(): Uint8Array {
    return this.buffer.slice(0, this.length);
  }

  /** Appends zero bytes until the size is a multiple of `alignment`. */
  alignTo(alignment: number): void {
    const remainder = this.length % alignment;
    if (remainder !== 0) {
      this.writeZeros(alignment - remainder);
    }
  }

  writeZeros(count: number): void {
    this.ensureCapacity(count);
    this.buffer.fill(0, this.length, this.length + count);
    this.length += count;
  }

  writeBytes(bytes: Uint8Array): void {
    this.ensureCapacity(bytes.length);
    this.buffer.set(bytes, this.length);
    this.length += bytes.length;
  }

  writeUint8(value: number): void {
    this.ensureCapacity(1);
    this.view.setUint8(this.length, value);
    this.length += 1;
  }

  writeUint16(value: number): void {
    this.ensureCapacity(2);
    this.view.setUint16(this.length, value, this.endianness === "little");
    this.length += 2;
  }

  writeUint32(value: number): void {
    this.ensureCapacity(4);
    this.view.setUint32(this.length, value, this.endianness === "little");
    this.length += 4;
  }

  /** Writes a 32-bit value at an offset that was already written (for offsets known only later). */
  setUint32At(offset: number, value: number): void {
    if (offset < 0 || offset + 4 > this.length) {
      throw new RangeError(`Cannot write 4 bytes at offset ${offset}: the buffer has ${this.length} bytes.`);
    }
    this.view.setUint32(offset, value, this.endianness === "little");
  }

  /** Like `setUint32At`, but always big-endian or little-endian, whatever the writer's endianness. */
  setUint32AtWithEndianness(offset: number, value: number, endianness: Endianness): void {
    if (offset < 0 || offset + 4 > this.length) {
      throw new RangeError(`Cannot write 4 bytes at offset ${offset}: the buffer has ${this.length} bytes.`);
    }
    this.view.setUint32(offset, value, endianness === "little");
  }

  private ensureCapacity(extraBytes: number): void {
    const needed = this.length + extraBytes;
    if (needed <= this.buffer.length) {
      return;
    }
    let capacity = this.buffer.length;
    while (capacity < needed) {
      capacity *= 2;
    }
    const larger = new Uint8Array(capacity);
    larger.set(this.buffer.subarray(0, this.length));
    this.buffer = larger;
    this.view = new DataView(this.buffer.buffer);
  }
}
