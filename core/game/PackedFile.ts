/** Reads parts of a large file. The recomp keeps all the files of the game in such a file. */

import { closeSync, openSync, readSync } from "node:fs";

export class PackedFile {
  readonly #path: string;

  constructor(path: string) {
    this.#path = path;
  }

  /** Reads one part. */
  read(offset: number, size: number): Uint8Array {
    return this.readParts((readPart) => readPart(offset, size));
  }

  /** Reads several parts. The file stays open until `read` ends, which is much faster for many small parts. */
  readParts<Result>(read: (readPart: (offset: number, size: number) => Uint8Array) => Result): Result {
    const handle = openSync(this.#path, "r");
    try {
      return read((offset, size) => {
        const bytes = new Uint8Array(size);
        const count = readSync(handle, bytes, 0, size, offset);
        if (count !== size) {
          throw new Error(`Could read only ${count} of the ${size} bytes at ${offset} in "${this.#path}".`);
        }
        return bytes;
      });
    } finally {
      closeSync(handle);
    }
  }
}
