/**
 * The list of the materials of the ground of a scene ("MaterialTable.bin"). A cell of the ground names its material by
 * its position in this list.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { ByteWriter } from "../../binary/ByteWriter.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";

/**
 * The file has a version, how many names there are, then the names. Each name takes the same number of bytes, with
 * zeros after it.
 */
const TABLE = { count: 2, names: 4, nameSize: 40 } as const;
/** A cell has one byte for the position of its material. */
const MOST_MATERIALS = 255;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function materialTablePath(scene: string): string {
  return `Voxel/Const/${scene}/MaterialTable.bin`;
}

/** The names of the materials of a scene, in their order. A scene without this file has none. */
export function readMaterialTable(source: GameFileSource, scene: string): string[] {
  const path = materialTablePath(scene);
  if (!source.has(path)) {
    return [];
  }
  const table = new ByteReader(source.readFile(path));
  return Array.from({ length: table.readUint16(TABLE.count) }, (_, index) => {
    const bytes = table.readBytes(TABLE.names + index * TABLE.nameSize, TABLE.nameSize);
    const end = bytes.indexOf(0);
    return decoder.decode(end < 0 ? bytes : bytes.subarray(0, end));
  });
}

/**
 * Adds materials at the end of a list. The ones that were there keep their position, because the cells of the game name
 * them by it.
 * ⚠️ The game does not draw a material correctly when it is missing from this list.
 */
export function extendMaterialTable(table: Uint8Array, added: readonly string[]): Uint8Array {
  const count = new ByteReader(table).readUint16(TABLE.count);
  if (table.length !== TABLE.names + count * TABLE.nameSize) {
    throw new Error(`a MaterialTable of ${table.length} bytes for ${count} names: not the expected layout.`);
  }
  if (count + added.length > MOST_MATERIALS) {
    throw new Error(`a MaterialTable holds at most ${MOST_MATERIALS} materials (a cell names its material in one byte).`);
  }
  const longer = new ByteWriter();
  longer.writeBytes(table);
  for (const name of added) {
    const bytes = encoder.encode(name);
    if (bytes.length >= TABLE.nameSize) {
      throw new Error(`the material name "${name}" is too long for a MaterialTable.`);
    }
    longer.setBytesAt(longer.reserve(TABLE.nameSize), bytes);
  }
  longer.setUint16At(TABLE.count, count + added.length);
  return longer.toBytes();
}
