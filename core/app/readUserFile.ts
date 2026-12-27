/** Reads a file that the user chose. Its size is checked first, because the app holds the whole file in memory. */

import { readFileSync, statSync } from "node:fs";

/** The largest mod or session that is read. The largest package made so far has about 10 MB. */
const USER_FILE_MAX = 512 * 1024 * 1024;

/** The bytes of a file that the user chose. It throws when it is not a file, or when it has more than `most` bytes. */
export function readUserFile(path: string, most = USER_FILE_MAX): Buffer {
  const { size } = statSync(path);
  if (size > most) {
    throw new Error(`This file is too large (${Math.ceil(size / 1024 / 1024)} MB; ${Math.floor(most / 1024 / 1024)} MB at most).`);
  }
  return readFileSync(path);
}
