/**
 * The files of a field. A field is a box of ground that the game computed in advance. A map lists its fields in
 * "VoxelField", and the files of a field are in the folder "Voxel/Const/<scene>/<Id of the field>/":
 *
 * - "Info.bin" has the number of cells and their size;
 * - "vhead.bin" and "vbody.bin" have the cells: how full each one is, and its material;
 * - "ehead.bin" and "ebody.bin" have the places where the surface goes through the edges of the cells.
 *
 * The cells are stored in chunks of 8 × 8 × 8. A "head" file has one bit for each chunk of the field: 1 when the "body"
 * file has this chunk. The "body" file has these chunks, one after the other. Each one is compressed, and its length
 * comes first. A chunk that is not there is empty.
 */

import { ByteReader } from "../../binary/ByteReader.ts";
import { mapVector, type Vector3 } from "../../geometry/vector3.ts";
import type { GameFileSource } from "../../maps/stageMapFile.ts";

export const CHUNK_SIDE = 8;
export const CHUNK_CELLS = CHUNK_SIDE ** 3;

/** Where the values of a cell are, in its bytes. The bytes after them say how two materials mix. */
export const CELL = { density: 0, material: 1, secondMaterial: 2, smallestSize: 3, usualSize: 8 } as const;
export const FULLEST_DENSITY = 255;
/** The surface is where the density is half of the fullest one. */
export const SURFACE_DENSITY = FULLEST_DENSITY / 2;

const INFO = { size: 36, magic: 0x5856, cells: 12, cellSize: 24 } as const;
const LENGTH_SIZE = 4;

export interface FieldShape {
  /** How many cells there are along X, Y and Z. */
  readonly cells: Vector3;
  /** In metres. */
  readonly cellSize: number;
  /** How many chunks there are along X, Y and Z. */
  readonly chunks: Vector3;
}

/** A "head" file and its "body" file. */
export interface ChunkFiles {
  readonly head: Uint8Array;
  readonly body: Uint8Array;
}

/** The two pairs of files: the cells, and the surface. */
export const CELL_FILES = "v";
export const SURFACE_FILES = "e";
export type ChunkFilesKind = typeof CELL_FILES | typeof SURFACE_FILES;

/** A chunk, still compressed. */
export interface StoredChunk {
  readonly index: number;
  readonly bytes: Uint8Array;
}

export function fieldFolder(scene: string, id: string): string {
  return `Voxel/Const/${scene}/${id}/`;
}

export function readFieldShape(source: GameFileSource, folder: string): FieldShape {
  const path = `${folder}Info.bin`;
  const info = new ByteReader(source.readFile(path));
  if (info.length < INFO.size || info.readUint32(0) !== INFO.magic) {
    throw new Error(`${path} is not a voxel field description.`);
  }
  const cells: Vector3 = [info.readUint32(INFO.cells), info.readUint32(INFO.cells + 4), info.readUint32(INFO.cells + 8)];
  return { cells, cellSize: info.readFloat32(INFO.cellSize), chunks: mapVector(cells, (count) => Math.ceil(count / CHUNK_SIDE)) };
}

export function chunkCountOf({ chunks }: FieldShape): number {
  return chunks[0] * chunks[1] * chunks[2];
}

export function chunkFilePaths(folder: string, kind: ChunkFilesKind): { readonly head: string; readonly body: string } {
  return { head: `${folder}${kind}head.bin`, body: `${folder}${kind}body.bin` };
}

export function readChunkFiles(source: GameFileSource, folder: string, kind: ChunkFilesKind): ChunkFiles {
  const paths = chunkFilePaths(folder, kind);
  return { head: source.readFile(paths.head), body: source.readFile(paths.body) };
}

/** The chunks of a "body" file, in their order. */
export function* storedChunks({ head, body }: ChunkFiles, chunkCount: number): Generator<StoredChunk> {
  const file = new ByteReader(body);
  let at = 0;
  for (let index = 0; index < chunkCount; index++) {
    if (hasChunk(head, index)) {
      const length = file.readUint32(at);
      yield { index, bytes: file.readBytes(at + LENGTH_SIZE, length) };
      at += LENGTH_SIZE + length;
    }
  }
}

/** The bits of a "head" file go from the highest one to the lowest one in each byte. */
function hasChunk(head: Uint8Array, index: number): boolean {
  return ((head[index >> 3] ?? 0) & bitOfChunk(index)) !== 0;
}

export function bitOfChunk(index: number): number {
  return 0x80 >> (index & 7);
}

/** The first cell of a chunk. */
export function firstCellOf(index: number, { chunks }: FieldShape): Vector3 {
  const x = index % chunks[0];
  const y = Math.floor(index / chunks[0]) % chunks[1];
  const z = Math.floor(index / (chunks[0] * chunks[1]));
  return [x * CHUNK_SIDE, y * CHUNK_SIDE, z * CHUNK_SIDE];
}
