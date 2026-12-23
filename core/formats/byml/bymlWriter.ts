/**
 * Writes typed BYML values back to a BYML document (version 7, little-endian or big-endian).
 *
 * Writing order (the same as the reference tool, so the output can be compared byte for byte):
 *   1. a 16-byte header, filled at the end;
 *   2. the key table, then the string table, each sorted by UTF-8 bytes (the game searches them by bisection);
 *   3. the root container, then its children depth first: a container writes its header and empty slots, then each
 *      child is written and its slot is filled.
 *
 * Sharing (option `shareIdenticalNodes`): the game's own writer stores identical sub-trees and identical 8-byte numbers
 * only once, and points every use to the same offset. Big maps need it: the RaceLevelStage map is 1.2 MB with sharing
 * and 3.9 MB without, and a larger file needs more room in the resource size table. To find identical sub-trees fast,
 * each value gets a number ("identity"), computed from the children's numbers, bottom up. Equal numbers mean equal
 * sub-trees, so the cost stays proportional to the size of the document.
 */

import { ByteWriter, type Endianness } from "../../binary/ByteWriter.ts";
import {
  BymlTypeCode,
  fourByteScalarCodes,
  type BymlArray,
  type BymlHash,
  type BymlScalar,
  type BymlValue,
} from "./bymlTypes.ts";

const HEADER_SIZE = 16;
/** The BYML version of all the game's documents. */
export const DEFAULT_BYML_VERSION = 7;
const EIGHT_BYTE_ALIGNMENT = 8;

const textEncoder = new TextEncoder();

export interface BymlWriteOptions {
  readonly version?: number;
  readonly endianness?: Endianness;
  readonly shareIdenticalNodes?: boolean;
}

/** Compares two strings by their UTF-8 bytes, the order the game uses for its key and string tables. */
export function compareUtf8(first: string, second: string): number {
  // The order of UTF-8 bytes is the order of code points. Comparing UTF-16 units gives the same order, except when a
  // surrogate (half of a code point above U+FFFF) meets a unit from U+E000 to U+FFFF: the surrogate's code point is
  // greater. So no text needs to be encoded (sorting the keys of big documents used to spend seconds encoding them).
  const length = Math.min(first.length, second.length);
  for (let index = 0; index < length; index++) {
    const a = first.charCodeAt(index);
    const b = second.charCodeAt(index);
    if (a !== b) {
      const firstIsSurrogate = a >= 0xd800 && a <= 0xdfff;
      const secondIsSurrogate = b >= 0xd800 && b <= 0xdfff;
      if (firstIsSurrogate !== secondIsSurrogate) {
        return firstIsSurrogate ? 1 : -1;
      }
      return a - b;
    }
  }
  return first.length - second.length;
}

export function writeByml(root: BymlArray | BymlHash | null, options: BymlWriteOptions = {}): Uint8Array {
  return new BymlEmitter(root, options).emitDocument();
}

function typeCodeOf(value: BymlValue): number {
  if (typeof value === "string") {
    return BymlTypeCode.string;
  }
  switch (value.kind) {
    case "scalar":
      return value.typeCode;
    case "binary":
      return BymlTypeCode.binary;
    case "array":
      return BymlTypeCode.array;
    case "hash":
      return BymlTypeCode.hash;
  }
}

function sortedHashEntries(hash: BymlHash): [string, BymlValue][] {
  return [...hash.entries.entries()].sort(([firstKey], [secondKey]) => compareUtf8(firstKey, secondKey));
}

function bytesToHex(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("hex");
}

function scalarIdentityKey(scalar: BymlScalar): string {
  return `s${scalar.typeCode}:${bytesToHex(scalar.bytes)}`;
}

class BymlEmitter {
  private readonly output: ByteWriter;
  private readonly endianness: Endianness;
  private readonly version: number;
  private readonly share: boolean;
  private readonly keyIndex = new Map<string, number>();
  private readonly stringIndex = new Map<string, number>();
  /** Identity number of each container (by object), when sharing. */
  private readonly containerIdentity = new Map<BymlArray | BymlHash, number>();
  /** Offset of each container already written, by identity number. */
  private readonly writtenContainers = new Map<number, number>();
  /** Offset of each 8-byte number already written, by its type and bytes. */
  private readonly writtenEightByteScalars = new Map<string, number>();

  private readonly root: BymlArray | BymlHash | null;

  constructor(root: BymlArray | BymlHash | null, options: BymlWriteOptions) {
    this.root = root;
    this.endianness = options.endianness ?? "little";
    this.version = options.version ?? DEFAULT_BYML_VERSION;
    this.share = options.shareIdenticalNodes ?? false;
    this.output = new ByteWriter(this.endianness);
  }

  emitDocument(): Uint8Array {
    const keys = new Set<string>();
    const strings = new Set<string>();
    if (this.root !== null) {
      this.collectKeysAndStrings(this.root, keys, strings);
    }
    const sortedKeys = [...keys].sort(compareUtf8);
    const sortedStrings = [...strings].sort(compareUtf8);
    sortedKeys.forEach((key, index) => this.keyIndex.set(key, index));
    sortedStrings.forEach((text, index) => this.stringIndex.set(text, index));

    this.output.writeZeros(HEADER_SIZE);
    const keyTableOffset = this.emitStringTable(sortedKeys);
    const stringTableOffset = this.emitStringTable(sortedStrings);
    if (this.share && this.root !== null) {
      this.computeIdentities(this.root, new Map<string, number>());
    }
    const rootOffset = this.root === null ? 0 : this.emitContainer(this.root);

    const header = new ByteWriter(this.endianness);
    header.writeBytes(textEncoder.encode(this.endianness === "little" ? "YB" : "BY"));
    header.writeUint16(this.version);
    header.writeUint32(keyTableOffset);
    header.writeUint32(stringTableOffset);
    header.writeUint32(rootOffset);
    const bytes = this.output.toBytes();
    bytes.set(header.toBytes(), 0);
    return bytes;
  }

  private collectKeysAndStrings(value: BymlValue, keys: Set<string>, strings: Set<string>): void {
    if (typeof value === "string") {
      strings.add(value);
      return;
    }
    if (value.kind === "array") {
      for (const item of value.items) {
        this.collectKeysAndStrings(item, keys, strings);
      }
    } else if (value.kind === "hash") {
      for (const [key, item] of value.entries) {
        keys.add(key);
        this.collectKeysAndStrings(item, keys, strings);
      }
    }
  }

  /** Writes the 4-byte header of a node: type code and item count. */
  private writeNodeHeader(typeCode: number, count: number): void {
    this.output.writeUint32(this.endianness === "little" ? (typeCode | (count << 8)) >>> 0 : ((typeCode << 24) | count) >>> 0);
  }

  private emitStringTable(strings: readonly string[]): number {
    if (strings.length === 0) {
      return 0;
    }
    this.output.alignTo(4);
    const tableOffset = this.output.size;
    const encoded = strings.map((text) => textEncoder.encode(text));
    this.writeNodeHeader(BymlTypeCode.stringTable, strings.length);
    let relativeOffset = 4 + 4 * (strings.length + 1);
    for (const bytes of encoded) {
      this.output.writeUint32(relativeOffset);
      relativeOffset += bytes.length + 1;
    }
    this.output.writeUint32(relativeOffset); // end of the last string
    for (const bytes of encoded) {
      this.output.writeBytes(bytes);
      this.output.writeUint8(0);
    }
    return tableOffset;
  }

  /**
   * Gives each value an identity number: equal numbers mean equal sub-trees. `interned` maps a description of the
   * value (built from the children's numbers) to its number.
   */
  private computeIdentities(value: BymlValue, interned: Map<string, number>): number {
    let description: string;
    if (typeof value === "string") {
      description = `t${JSON.stringify(value)}`;
    } else if (value.kind === "scalar") {
      description = scalarIdentityKey(value);
    } else if (value.kind === "binary") {
      description = `b${bytesToHex(value.data)}`;
    } else if (value.kind === "array") {
      description = `l${value.items.map((item) => this.computeIdentities(item, interned)).join(",")}`;
    } else {
      const parts = sortedHashEntries(value).map(
        ([key, item]) => `${JSON.stringify(key)}=${this.computeIdentities(item, interned)}`,
      );
      description = `d${parts.join(",")}`;
    }
    let identity = interned.get(description);
    if (identity === undefined) {
      identity = interned.size;
      interned.set(description, identity);
    }
    if (typeof value !== "string" && (value.kind === "array" || value.kind === "hash")) {
      this.containerIdentity.set(value, identity);
    }
    return identity;
  }

  /** Writes a container and its children; returns the container's offset. */
  private emitContainer(container: BymlArray | BymlHash): number {
    let identity: number | undefined;
    if (this.share) {
      identity = this.containerIdentity.get(container);
      if (identity === undefined) {
        throw new Error("Internal error: a container has no identity number.");
      }
      const existing = this.writtenContainers.get(identity);
      if (existing !== undefined) {
        return existing;
      }
    }
    this.output.alignTo(4);
    const containerOffset = this.output.size;
    let items: BymlValue[];
    let keys: (string | null)[];
    if (container.kind === "array") {
      items = [...container.items];
      keys = items.map(() => null);
      this.writeNodeHeader(BymlTypeCode.array, items.length);
      for (const item of items) {
        this.output.writeUint8(typeCodeOf(item));
      }
      this.output.alignTo(4);
    } else {
      const entries = sortedHashEntries(container);
      items = entries.map(([, item]) => item);
      keys = entries.map(([key]) => key);
      this.writeNodeHeader(BymlTypeCode.hash, items.length);
    }
    if (identity !== undefined) {
      this.writtenContainers.set(identity, containerOffset);
    }
    const slotsStart = this.output.size;
    const slotStride = container.kind === "array" ? 4 : 8;
    this.output.writeZeros(slotStride * items.length);
    items.forEach((item, index) => {
      const key = keys[index] ?? null;
      let slot = slotsStart + slotStride * index;
      if (key !== null) {
        const keyNumber = this.keyIndex.get(key);
        if (keyNumber === undefined) {
          throw new Error(`Internal error: key "${key}" is not in the key table.`);
        }
        const typeCode = typeCodeOf(item);
        const entryWord = this.endianness === "little" ? (keyNumber | (typeCode << 24)) >>> 0 : ((keyNumber << 8) | typeCode) >>> 0;
        this.output.setUint32At(slot, entryWord);
        slot += 4;
      }
      this.output.setUint32At(slot, this.emitValue(item));
    });
    return containerOffset;
  }

  /** Writes what a value needs outside its slot, and returns what goes into the slot. */
  private emitValue(value: BymlValue): number {
    if (typeof value === "string") {
      const index = this.stringIndex.get(value);
      if (index === undefined) {
        throw new Error(`Internal error: string "${value}" is not in the string table.`);
      }
      return index;
    }
    switch (value.kind) {
      case "scalar":
        return this.emitScalar(value);
      case "binary": {
        this.output.alignTo(4);
        const offset = this.output.size;
        this.output.writeUint32(value.data.length);
        this.output.writeBytes(value.data);
        return offset;
      }
      case "array":
      case "hash":
        return this.emitContainer(value);
    }
  }

  private emitScalar(scalar: BymlScalar): number {
    if (fourByteScalarCodes.has(scalar.typeCode)) {
      // The slot holds the value; `bytes` is little-endian, and the slot is written in the file's order.
      return new DataView(scalar.bytes.buffer, scalar.bytes.byteOffset, 4).getUint32(0, true);
    }
    const key = scalarIdentityKey(scalar);
    if (this.share) {
      const existing = this.writtenEightByteScalars.get(key);
      if (existing !== undefined) {
        return existing;
      }
    }
    this.output.alignTo(EIGHT_BYTE_ALIGNMENT);
    const offset = this.output.size;
    this.output.writeBytes(this.endianness === "little" ? scalar.bytes : scalar.bytes.slice().reverse());
    if (this.share) {
      this.writtenEightByteScalars.set(key, offset);
    }
    return offset;
  }
}
