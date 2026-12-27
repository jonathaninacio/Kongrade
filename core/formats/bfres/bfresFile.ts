/**
 * Reads numbers, texts and places in a model file of the game (.bfres). A read outside the file gives a clear error,
 * and not a wrong value.
 */

import type { Vector3 } from "../../geometry/vector3.ts";
import { DICTIONARY, DICTIONARY_NODE } from "./bfresLayout.ts";
import type { Vector4 } from "./modelTypes.ts";

const SIGNATURE = "FRES    ";
const textDecoder = new TextDecoder("utf-8", { fatal: true });
/** The size of a place in the file. */
export const PLACE_SIZE = 8;

/** Opens a file, and refuses one that is not a model file. */
export function openBfres(bytes: Uint8Array): BfresBytes {
  const file = new BfresBytes(bytes);
  const signature = String.fromCharCode(...file.slice(0, SIGNATURE.length));
  if (signature !== SIGNATURE) {
    throw new Error(`This is not a BFRES file: it starts with "${signature}".`);
  }
  return file;
}

export class BfresBytes {
  readonly bytes: Uint8Array;
  readonly #view: DataView;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.#view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  #check(at: number, count: number): void {
    if (!Number.isInteger(at) || at < 0 || at + count > this.bytes.length) {
      throw new RangeError(`This BFRES file is broken: it needs ${count} bytes at ${at}, but it has ${this.bytes.length}.`);
    }
  }

  u8(at: number): number {
    this.#check(at, 1);
    return this.#view.getUint8(at);
  }

  u16(at: number): number {
    this.#check(at, 2);
    return this.#view.getUint16(at, true);
  }

  i16(at: number): number {
    this.#check(at, 2);
    return this.#view.getInt16(at, true);
  }

  u32(at: number): number {
    this.#check(at, 4);
    return this.#view.getUint32(at, true);
  }

  f32(at: number): number {
    this.#check(at, 4);
    return this.#view.getFloat32(at, true);
  }

  vector3(at: number): Vector3 {
    return [this.f32(at), this.f32(at + 4), this.f32(at + 8)];
  }

  vector4(at: number): Vector4 {
    return [this.f32(at), this.f32(at + 4), this.f32(at + 8), this.f32(at + 12)];
  }

  slice(at: number, count: number): Uint8Array {
    this.#check(at, count);
    return this.bytes.subarray(at, at + count);
  }

  /** The place in the file that is written at `at`. It is 0 when the field leads to nothing. */
  placeAt(at: number): number {
    this.#check(at, PLACE_SIZE);
    const place = this.#view.getBigUint64(at, true);
    if (place >= BigInt(this.bytes.length)) {
      throw new RangeError(`This BFRES file is broken: the offset at ${at} points outside the file.`);
    }
    return Number(place);
  }

  /** The place that is written at `at`. The part there must start with these 4 letters. */
  partAt(at: number, signature: string): number {
    const start = this.placeAt(at);
    const found = String.fromCharCode(...this.slice(start, signature.length));
    if (found !== signature) {
      throw new Error(`This BFRES file is broken: "${signature}" was expected at ${start}, "${found}" was found.`);
    }
    return start;
  }

  /** The text that the place at `at` leads to. A text has its size before it, on 2 bytes. */
  textAt(at: number): string {
    const start = this.placeAt(at);
    return start === 0 ? "" : textDecoder.decode(this.slice(start + 2, this.u16(start)));
  }

  /** The names of the list that the place at `at` leads to. */
  namesAt(at: number): string[] {
    const dictionary = this.placeAt(at);
    if (dictionary === 0) {
      return [];
    }
    const firstNode = dictionary + DICTIONARY.nodes + DICTIONARY_NODE.size;
    return placesOf(firstNode, this.u32(dictionary + DICTIONARY.count), DICTIONARY_NODE.size).map((node) => this.textAt(node + DICTIONARY_NODE.name));
  }
}

/** The places of the parts of a list. All of them have the same size. */
export function placesOf(first: number, count: number, size: number): number[] {
  const places: number[] = [];
  for (let index = 0; index < count; index++) {
    places.push(first + size * index);
  }
  return places;
}

export function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}
