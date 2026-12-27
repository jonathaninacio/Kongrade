/**
 * Writes a zip file.
 */

import { crc32, deflateRawSync } from "node:zlib";
import { ByteWriter } from "../../binary/ByteWriter.ts";
import { findUnsafeNameReason } from "./fileNames.ts";
import { END_RECORD, FILE_HEADER, FLAG, LIST_ENTRY, METHOD } from "./zipLayout.ts";

/** The version of the format that a program must know to read the file. */
const VERSION = 20;

export function writeZip(files: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const output = new ByteWriter("little");
  const list = new ByteWriter("little");
  for (const [name, data] of [...files].sort(([first], [second]) => (first < second ? -1 : 1))) {
    writeFile(output, list, name, data);
  }
  const listStart = output.size;
  output.writeBytes(list.toBytes());
  output.writeUint32(END_RECORD.signature);
  output.writeZeros(4);
  output.writeUint16(files.size);
  output.writeUint16(files.size);
  output.writeUint32(list.size);
  output.writeUint32(listStart);
  output.writeUint16(0);
  return output.toBytes();
}

/** Writes a file, and adds its entry to the list. */
function writeFile(output: ByteWriter, list: ByteWriter, name: string, data: Uint8Array): void {
  const reason = findUnsafeNameReason(name);
  if (reason !== null) {
    throw new Error(`Cannot write "${name}" in a zip file: ${reason}.`);
  }
  const start = output.size;
  const nameBytes = new TextEncoder().encode(name);
  const compressed = deflateRawSync(data);
  const isCompressed = compressed.length < data.length;
  const stored = isCompressed ? compressed : data;

  const description = new ByteWriter("little");
  description.writeUint16(VERSION);
  description.writeUint16(FLAG.utf8Name);
  description.writeUint16(isCompressed ? METHOD.deflate : METHOD.stored);
  // The date of the file is left empty.
  description.writeUint32(0);
  description.writeUint32(crc32(data));
  description.writeUint32(stored.length);
  description.writeUint32(data.length);
  description.writeUint16(nameBytes.length);
  description.writeUint16(0);

  output.writeUint32(FILE_HEADER.signature);
  output.writeBytes(description.toBytes());
  output.writeBytes(nameBytes);
  output.writeBytes(stored);

  list.writeUint32(LIST_ENTRY.signature);
  list.writeUint16(VERSION);
  list.writeBytes(description.toBytes());
  list.writeZeros(10);
  list.writeUint32(start);
  list.writeBytes(nameBytes);
}
