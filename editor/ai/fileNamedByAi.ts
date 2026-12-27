/**
 * The files that the AI names. A file that exists is never written over, except the open session's own.
 */

import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import type { JsonValue } from "../../core/formats/json.ts";

/** Two slashes at the start name another computer: "\\server\folder". */
const NETWORK_SHARE = /^[\\/]{2}/;

/**
 * The whole path of the file. It is refused when it is not on this computer: only opening it would send the user's
 * Windows sign-in to the other one. The name is looked at as it was given too, because outside Windows it would become
 * a file of that odd name here.
 */
export function fileNamedByAi(path: JsonValue | undefined, extension: string): string {
  if (typeof path !== "string" || path.trim() === "") {
    throw new Error("A file path is needed.");
  }
  const whole = resolve(path);
  if (NETWORK_SHARE.test(path) || NETWORK_SHARE.test(whole)) {
    throw new Error("The file must be on this computer: a network share cannot be named here.");
  }
  if (extname(whole).toLowerCase() !== `.${extension}`) {
    throw new Error(`The file must end in .${extension}.`);
  }
  return whole;
}

export function newFileNamedByAi(path: JsonValue | undefined, extension: string): string {
  const whole = fileNamedByAi(path, extension);
  if (existsSync(whole)) {
    throw new Error(`${whole} exists already: give another file.`);
  }
  return whole;
}
