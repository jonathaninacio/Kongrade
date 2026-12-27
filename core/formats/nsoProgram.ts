/** Reads the program of the game, the file "exefs/main". Only its data are read, never its code. */

import { ByteReader } from "../binary/ByteReader.ts";
import { decompressLz4Block } from "./lz4.ts";

/** The places of the fields that say where the data are. */
const HEADER = { compressedParts: 0x0c, dataStart: 0x30, dataSize: 0x38, storedDataSize: 0x68 } as const;
/** This bit says that the data are compressed. */
const DATA_IS_COMPRESSED = 0b100;

/** The data of the program, decompressed. */
export function nsoDataSegment(program: Uint8Array): Uint8Array {
  const reader = new ByteReader(program);
  if (reader.readAscii(0, 4) !== "NSO0") {
    throw new Error("This is not an NSO program file.");
  }
  const start = reader.readUint32(HEADER.dataStart);
  const size = reader.readUint32(HEADER.dataSize);
  const isCompressed = (reader.readUint32(HEADER.compressedParts) & DATA_IS_COMPRESSED) !== 0;
  return isCompressed ? decompressLz4Block(reader.readBytes(start, reader.readUint32(HEADER.storedDataSize)), size) : reader.readBytes(start, size).slice();
}
