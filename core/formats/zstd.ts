/**
 * Compresses and decompresses with Zstandard. The game does it for most of its files, whose names end with ".zs".
 * Node.js has Zstandard since its version 23.8, so the project needs no package for it.
 */

import { constants, zstdCompressSync, zstdDecompressSync } from "node:zlib";

/**
 * 19 is the strongest usual level of Zstandard. The files are small, and there are few of them, so the time does not
 * matter much. The game reads any level.
 */
const DEFAULT_COMPRESSION_LEVEL = 19;

export function decompressZstd(compressed: Uint8Array): Uint8Array {
  return new Uint8Array(zstdDecompressSync(compressed));
}

export function compressZstd(data: Uint8Array, level: number = DEFAULT_COMPRESSION_LEVEL): Uint8Array {
  return new Uint8Array(
    zstdCompressSync(data, { params: { [constants.ZSTD_c_compressionLevel]: level } }),
  );
}
