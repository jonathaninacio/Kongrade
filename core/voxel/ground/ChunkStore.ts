/**
 * The chunks of a field, for a "head" file and its "body" file (see `fieldFiles.ts`). They can be read, changed and
 * written again.
 *
 * A chunk is decompressed when it is asked for. The other chunks are written again as they were.
 */

import { ByteWriter } from "../../binary/ByteWriter.ts";
import { compressZstd, decompressZstd } from "../../formats/zstd.ts";
import { bitOfChunk, CHUNK_CELLS, type ChunkFiles, storedChunks } from "./fieldFiles.ts";

/** The game reads any level of compression. This one is fast, and an install writes many chunks. */
const COMPRESSION_LEVEL = 3;

export class ChunkStore {
  /** How many bytes a cell has. */
  readonly cellSize: number;
  readonly #headSize: number;
  readonly #stored: ReadonlyMap<number, Uint8Array>;
  readonly #opened = new Map<number, Uint8Array>();

  /** `usualCellSize` is for a file that has no chunk yet. */
  constructor(files: ChunkFiles, chunkCount: number, usualCellSize: number) {
    this.#headSize = files.head.length;
    this.#stored = new Map([...storedChunks(files, chunkCount)].map(({ index, bytes }) => [index, bytes]));
    const [first] = this.#stored.values();
    this.cellSize = first === undefined ? usualCellSize : decompressZstd(first).length / CHUNK_CELLS;
  }

  /** The cells of a chunk, or undefined when the field does not have this chunk. */
  read(index: number): Uint8Array | undefined {
    const opened = this.#opened.get(index);
    const stored = this.#stored.get(index);
    if (opened !== undefined || stored === undefined) {
      return opened;
    }
    const chunk = decompressZstd(stored);
    if (chunk.length !== CHUNK_CELLS * this.cellSize) {
      throw new Error(`a chunk holds ${chunk.length} bytes, not ${CHUNK_CELLS * this.cellSize} as the others.`);
    }
    this.#opened.set(index, chunk);
    return chunk;
  }

  /** The cells of a chunk, to be changed. A chunk that the field does not have is made, empty. */
  open(index: number): Uint8Array {
    const known = this.read(index);
    if (known !== undefined) {
      return known;
    }
    const chunk = new Uint8Array(CHUNK_CELLS * this.cellSize);
    this.#opened.set(index, chunk);
    return chunk;
  }

  /** The two files. The chunks that are empty are left out. */
  toFiles(): ChunkFiles {
    const head = new Uint8Array(this.#headSize);
    const body = new ByteWriter();
    const indexes = new Set([...this.#stored.keys(), ...this.#opened.keys()]);
    for (const index of [...indexes].sort((a, b) => a - b)) {
      const bytes = this.#bytesOf(index);
      if (bytes !== undefined) {
        head[index >> 3] = (head[index >> 3] ?? 0) | bitOfChunk(index);
        body.writeUint32(bytes.length);
        body.writeBytes(bytes);
      }
    }
    return { head, body: body.toBytes() };
  }

  /** The compressed bytes of a chunk, or undefined when it is empty. */
  #bytesOf(index: number): Uint8Array | undefined {
    const opened = this.#opened.get(index);
    if (opened === undefined) {
      return this.#stored.get(index);
    }
    return opened.some((byte) => byte !== 0) ? compressZstd(opened, COMPRESSION_LEVEL) : undefined;
  }
}
