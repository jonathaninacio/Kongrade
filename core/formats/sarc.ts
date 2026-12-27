/**
 * SARC archives. The game keeps most of its files in them: one archive has several files, each with its name. For
 * example, "StageData/RaceLevelStage.alsarc" has the document of a map, "RaceLevelStage.byml".
 *
 * An archive has a header, then a list of its files, then their names, and then their bytes. The list is in the order
 * of a number computed from each name, so that the game finds a file quickly. All the numbers are little-endian.
 *
 * The archives written here are the same as the ones of the game, byte for byte.
 */

import { ByteReader } from "../binary/ByteReader.ts";
import { ByteWriter } from "../binary/ByteWriter.ts";

const HEADER_SIZE = 0x14;
const LIST_HEADER_SIZE = 0x0c;
const LIST_ENTRY_SIZE = 0x10;
const NAMES_HEADER_SIZE = 0x08;
/** The game writes this number to say that the archive is little-endian. */
const BYTE_ORDER_MARK = 0xfeff;
const VERSION = 0x0100;

/** In the list, this bit says that a file has a name. The files of the game always have one. */
const HAS_NAME = 0x01000000;
/** In the list, the place of a name is in these bits. It counts groups of 4 bytes. */
const NAME_PLACE_MASK = 0xffff;
const NAME_ALIGNMENT = 4;

/** Almost all the archives of the game compute the number of a name with this multiplier. */
const USUAL_MULTIPLIER = 0x65;
/** The bytes of a file start at a multiple of this number, in the archives of the maps. */
const USUAL_ALIGNMENT = 0x80;

const textEncoder = new TextEncoder();

export interface SarcArchive {
  /** The files by name, in the order of the archive. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The multiplier that computes the number of a name. The archive says which one it uses. */
  readonly hashMultiplier: number;
}

export function readSarc(data: Uint8Array): SarcArchive {
  const reader = new ByteReader(data, "little");
  if (reader.readAscii(0, 4) !== "SARC") {
    throw new Error('This is not a SARC archive: it does not start with "SARC".');
  }
  if (reader.readUint16(6) !== BYTE_ORDER_MARK) {
    throw new Error("This SARC archive is big-endian; only little-endian archives are supported.");
  }
  const list = reader.readUint16(4);
  const dataStart = reader.readUint32(0x0c);
  if (reader.readAscii(list, 4) !== "SFAT") {
    throw new Error("The SARC archive has no SFAT table where it should be.");
  }
  const fileCount = reader.readUint16(list + 6);
  const firstEntry = list + LIST_HEADER_SIZE;
  const names = firstEntry + LIST_ENTRY_SIZE * fileCount + NAMES_HEADER_SIZE;

  const files = new Map<string, Uint8Array>();
  for (let index = 0; index < fileCount; index++) {
    const entry = firstEntry + LIST_ENTRY_SIZE * index;
    const nameField = reader.readUint32(entry + 4);
    if ((nameField & HAS_NAME) === 0) {
      throw new Error("This SARC archive has a file without a name; such archives are not supported.");
    }
    const name = reader.readZeroTerminatedString(names + (nameField & NAME_PLACE_MASK) * NAME_ALIGNMENT);
    const start = reader.readUint32(entry + 8);
    const end = reader.readUint32(entry + 12);
    files.set(name, reader.readBytes(dataStart + start, end - start).slice());
  }
  return { files, hashMultiplier: reader.readUint32(list + 8) };
}

/** The number of a name. The game reads each byte of the name as a number from -128 to 127. */
export function computeSarcNameHash(name: string, multiplier: number): number {
  let hash = 0;
  for (const byte of textEncoder.encode(name)) {
    const signedByte = byte < 0x80 ? byte : byte - 0x100;
    hash = (Math.imul(hash, multiplier) + signedByte) >>> 0;
  }
  return hash;
}

export function writeSarc(files: ReadonlyMap<string, Uint8Array>, hashMultiplier = USUAL_MULTIPLIER, alignment = USUAL_ALIGNMENT): Uint8Array {
  const entries = [...files]
    .map(([name, data]) => ({ name, data, hash: computeSarcNameHash(name, hashMultiplier) }))
    .sort((first, second) => first.hash - second.hash);
  const names = joined(entries.map(({ name }) => textEncoder.encode(`${name}\0`)), NAME_ALIGNMENT);
  const data = joined(entries.map((entry) => entry.data), alignment);
  const listSize = LIST_HEADER_SIZE + LIST_ENTRY_SIZE * entries.length;
  const headersEnd = HEADER_SIZE + listSize + NAMES_HEADER_SIZE + Math.ceil(names.bytes.length / NAME_ALIGNMENT) * NAME_ALIGNMENT;
  const dataStart = Math.ceil(headersEnd / alignment) * alignment;

  const output = new ByteWriter("little");
  output.writeBytes(textEncoder.encode("SARC"));
  output.writeUint16(HEADER_SIZE);
  output.writeUint16(BYTE_ORDER_MARK);
  output.writeUint32(dataStart + data.bytes.length);
  output.writeUint32(dataStart);
  output.writeUint16(VERSION);
  output.writeUint16(0);

  output.writeBytes(textEncoder.encode("SFAT"));
  output.writeUint16(LIST_HEADER_SIZE);
  output.writeUint16(entries.length);
  output.writeUint32(hashMultiplier);
  entries.forEach((entry, index) => {
    const start = data.starts[index] ?? 0;
    output.writeUint32(entry.hash);
    output.writeUint32(HAS_NAME | ((names.starts[index] ?? 0) / NAME_ALIGNMENT));
    output.writeUint32(start);
    output.writeUint32(start + entry.data.length);
  });

  output.writeBytes(textEncoder.encode("SFNT"));
  output.writeUint16(NAMES_HEADER_SIZE);
  output.writeUint16(0);
  output.writeBytes(names.bytes);
  output.alignTo(alignment);
  output.writeBytes(data.bytes);
  return output.toBytes();
}

/** Puts blocks of bytes one after the other. Each one starts at a multiple of `alignment`. */
function joined(blocks: readonly Uint8Array[], alignment: number): { readonly bytes: Uint8Array; readonly starts: readonly number[] } {
  const output = new ByteWriter("little");
  const starts = blocks.map((block) => {
    output.alignTo(alignment);
    const start = output.size;
    output.writeBytes(block);
    return start;
  });
  return { bytes: output.toBytes(), starts };
}
