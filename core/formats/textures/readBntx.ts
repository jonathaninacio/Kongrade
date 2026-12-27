/**
 * Reads a texture of the game. Each one is in a file "Tex/<name>.bntx.zs".
 *
 * A texture has several levels: the first one has its full size, and each next one is twice smaller. Their pixels stay
 * as they are in the file, in the order of the console (`blockLinear.ts`) and compressed (`textureFormats.ts`).
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { type TextureFormat, textureFormatOf } from "./textureFormats.ts";

export interface Texture {
  readonly name: string;
  readonly format: TextureFormat;
  readonly width: number;
  readonly height: number;
  /** How the pixels of the first level are ordered. See `blockLinear.ts`. */
  readonly columnHeight: number;
  /** The bytes of each level. The first one has the full size. */
  readonly levels: readonly Uint8Array[];
}

/** The places of the fields of the file. */
const HEADER = { textureCount: 0x24, textures: 0x28 } as const;
/** The places of the fields of a texture. */
const TEXTURE = {
  levelCount: 0x16,
  format: 0x1c,
  width: 0x24,
  height: 0x28,
  columnHeight: 0x34,
  size: 0x50,
  name: 0x60,
  levels: 0x70,
} as const;
/** The size of a place in the file, in bytes. */
const PLACE_SIZE = 8;

/** Reads the first texture of a file. The files of the game only have one. */
export function readBntx(bytes: Uint8Array): Texture {
  const reader = new ByteReader(bytes);
  const signature = reader.readAscii(0, 4);
  if (signature !== "BNTX") {
    throw new Error(`This is not a BNTX file: it starts with "${signature}".`);
  }
  if (reader.readUint32(HEADER.textureCount) === 0) {
    throw new Error("This BNTX file holds no texture.");
  }
  const texture = reader.readOffset64(reader.readOffset64(HEADER.textures));
  if (reader.readAscii(texture, 4) !== "BRTI") {
    throw new Error("This BNTX file has no texture description where it says.");
  }
  const name = reader.readOffset64(texture + TEXTURE.name);
  return {
    name: reader.readText(name + 2, reader.readUint16(name)),
    format: textureFormatOf(reader.readUint32(texture + TEXTURE.format)),
    width: reader.readUint32(texture + TEXTURE.width),
    height: reader.readUint32(texture + TEXTURE.height),
    // The file has the power of 2 that gives this height.
    columnHeight: 1 << (reader.readUint32(texture + TEXTURE.columnHeight) & 0b111),
    levels: readLevels(reader, texture),
  };
}

function readLevels(reader: ByteReader, texture: number): Uint8Array[] {
  const places = reader.readOffset64(texture + TEXTURE.levels);
  const levelCount = reader.readUint16(texture + TEXTURE.levelCount);
  const starts = Array.from({ length: levelCount }, (_, level) => reader.readOffset64(places + PLACE_SIZE * level));
  const end = (starts[0] ?? 0) + reader.readUint32(texture + TEXTURE.size);
  return starts.map((start, level) => reader.readBytes(start, (starts[level + 1] ?? end) - start));
}
