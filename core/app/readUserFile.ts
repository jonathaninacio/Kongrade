/** Reads a file the user chose, once its size is known to be one the apps can hold in memory. */

import { readFileSync, statSync } from "node:fs";

/** The largest mod or session read (the largest package made so far: about 10 MB). */
export const USER_FILE_MAX = 512 * 1024 * 1024;

/** The bytes of a file the user chose; throws when it is no file, or larger than `most` bytes. */
export function readUserFile(path: string, most = USER_FILE_MAX): Buffer {
  const { size } = statSync(path);
  if (size > most) {
    throw new Error(`This file is too large (${Math.ceil(size / 1024 / 1024)} MB; ${Math.floor(most / 1024 / 1024)} MB at most).`);
  }
  return readFileSync(path);
}
