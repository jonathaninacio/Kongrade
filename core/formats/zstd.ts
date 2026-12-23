/**
 * Zstandard compression, used by the game for most files (their name ends with ".zs").
 *
 * Node.js has Zstandard built in since version 23.8, so the project needs no extra library for it.
 */

import { zstdCompressSync, zstdDecompressSync, constants } from "node:zlib";

/**
 * The compression level for the files we write. 19 is the strongest "normal" level of Zstandard: the files are small,
 * and compression time does not matter much because we only write a few files per build. The game can read any level.
 */
export const DEFAULT_COMPRESSION_LEVEL = 19;

export function decompressZstd(compressed: Uint8Array): Uint8Array {
  return new Uint8Array(zstdDecompressSync(compressed));
}

export function compressZstd(data: Uint8Array, level: number = DEFAULT_COMPRESSION_LEVEL): Uint8Array {
  return new Uint8Array(
    zstdCompressSync(data, { params: { [constants.ZSTD_c_compressionLevel]: level } }),
  );
}
