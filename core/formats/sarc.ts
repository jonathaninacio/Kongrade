/**
 * SARC archives: the game's container format. One SARC holds several named files (for example a map archive
 * "StageData/RaceLevelStage.alsarc" holds the map document "RaceLevelStage.byml").
 *
 * Layout (all numbers little-endian):
 *   - SARC header (0x14 bytes): signature, header size, byte-order mark 0xFEFF, file size, offset of the data, version.
 *   - SFAT table: one 16-byte entry per file: name hash, name offset (with a flag), data start, data end.
 *     Entries are sorted by name hash, so the game can search them quickly.
 *   - SFNT table: the file names, each ending with a zero byte and padded to 4 bytes.
 *   - The file data, each file aligned (the game uses 0x80 for the files we touch).
 *
 * The writer rebuilds archives byte for byte like the game's own tool, when it gets the same hash multiplier and
 * alignment. The round-trip tests check this on the real game files.
 */

import { ByteReader } from "../binary/ByteReader.ts";
import { ByteWriter } from "../binary/ByteWriter.ts";

const SARC_HEADER_SIZE = 0x14;
const SFAT_HEADER_SIZE = 0x0c;
const SFAT_ENTRY_SIZE = 0x10;
const SFNT_HEADER_SIZE = 0x08;
const BYTE_ORDER_MARK = 0xfeff;
const SARC_VERSION = 0x0100;

/** Set in the "name offset" field of an SFAT entry when the file has a name. The game's archives always have names. */
const HAS_NAME_FLAG = 0x01000000;
const NAME_OFFSET_MASK = 0xffff;

/** The hash multiplier that almost every game archive uses. It is stored in each archive, and we keep it. */
export const DEFAULT_HASH_MULTIPLIER = 0x65;
/** The data alignment of the archives we write; the map archives of the game use it. */
export const DEFAULT_DATA_ALIGNMENT = 0x80;

const textEncoder = new TextEncoder();

export interface SarcArchive {
  /** The files of the archive, by name, in the order of the archive. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  /** The multiplier of the name hash, stored in the archive. */
  readonly hashMultiplier: number;
}

export function readSarc(data: Uint8Array): SarcArchive {
  const reader = new ByteReader(data, "little");
  if (reader.readAscii(0, 4) !== "SARC") {
    throw new Error("This is not a SARC archive: it does not start with \"SARC\".");
  }
  if (reader.readUint16(6) !== BYTE_ORDER_MARK) {
    throw new Error("This SARC archive is big-endian; only little-endian archives are supported.");
  }
  const headerSize = reader.readUint16(4);
  const dataOffset = reader.readUint32(0x0c);
  if (reader.readAscii(headerSize, 4) !== "SFAT") {
    throw new Error("The SARC archive has no SFAT table where it should be.");
  }
  const fileCount = reader.readUint16(headerSize + 6);
  const hashMultiplier = reader.readUint32(headerSize + 8);
  const firstEntry = headerSize + SFAT_HEADER_SIZE;
  const namesStart = firstEntry + SFAT_ENTRY_SIZE * fileCount + SFNT_HEADER_SIZE;

  const files = new Map<string, Uint8Array>();
  for (let index = 0; index < fileCount; index++) {
    const entry = firstEntry + SFAT_ENTRY_SIZE * index;
    const nameField = reader.readUint32(entry + 4);
    if ((nameField & HAS_NAME_FLAG) === 0) {
      throw new Error("This SARC archive has a file without a name; such archives are not supported.");
    }
    const name = reader.readZeroTerminatedString(namesStart + (nameField & NAME_OFFSET_MASK) * 4);
    const start = reader.readUint32(entry + 8);
    const end = reader.readUint32(entry + 12);
    files.set(name, reader.readBytes(dataOffset + start, end - start).slice());
  }
  return { files, hashMultiplier };
}

/** The hash of a file name, as the game computes it: bytes are read as signed numbers. */
export function computeSarcNameHash(name: string, multiplier: number): number {
  let hash = 0;
  for (const byte of textEncoder.encode(name)) {
    const signedByte = byte < 0x80 ? byte : byte - 0x100;
    hash = (Math.imul(hash, multiplier) + signedByte) >>> 0;
  }
  return hash;
}

export function writeSarc(
  files: ReadonlyMap<string, Uint8Array>,
  hashMultiplier: number = DEFAULT_HASH_MULTIPLIER,
  dataAlignment: number = DEFAULT_DATA_ALIGNMENT,
): Uint8Array {
  const entries = [...files.entries()]
    .map(([name, data]) => ({ name, data, hash: computeSarcNameHash(name, hashMultiplier) }))
    .sort((first, second) => first.hash - second.hash);

  const names = new ByteWriter("little");
  const nameOffsets: number[] = [];
  for (const entry of entries) {
    nameOffsets.push(names.size / 4);
    names.writeBytes(textEncoder.encode(entry.name));
    names.writeUint8(0);
    names.alignTo(4);
  }

  const headerEnd = SARC_HEADER_SIZE + SFAT_HEADER_SIZE + SFAT_ENTRY_SIZE * entries.length + SFNT_HEADER_SIZE + names.size;
  const dataOffset = Math.ceil(headerEnd / dataAlignment) * dataAlignment;

  const body = new ByteWriter("little");
  const ranges: { start: number; end: number }[] = [];
  for (const entry of entries) {
    body.alignTo(dataAlignment);
    ranges.push({ start: body.size, end: body.size + entry.data.length });
    body.writeBytes(entry.data);
  }

  const output = new ByteWriter("little");
  output.writeBytes(textEncoder.encode("SARC"));
  output.writeUint16(SARC_HEADER_SIZE);
  output.writeUint16(BYTE_ORDER_MARK);
  output.writeUint32(0); // the file size, written at the end
  output.writeUint32(dataOffset);
  output.writeUint16(SARC_VERSION);
  output.writeUint16(0);

  output.writeBytes(textEncoder.encode("SFAT"));
  output.writeUint16(SFAT_HEADER_SIZE);
  output.writeUint16(entries.length);
  output.writeUint32(hashMultiplier);
  entries.forEach((entry, index) => {
    const range = ranges[index];
    const nameOffset = nameOffsets[index];
    if (range === undefined || nameOffset === undefined) {
      throw new Error("Internal error: an archive entry has no data range.");
    }
    output.writeUint32(entry.hash);
    output.writeUint32(HAS_NAME_FLAG | nameOffset);
    output.writeUint32(range.start);
    output.writeUint32(range.end);
  });

  output.writeBytes(textEncoder.encode("SFNT"));
  output.writeUint16(SFNT_HEADER_SIZE);
  output.writeUint16(0);
  output.writeBytes(names.toBytes());
  output.writeZeros(dataOffset - output.size);
  output.writeBytes(body.toBytes());
  output.setUint32At(8, output.size);
  return output.toBytes();
}
