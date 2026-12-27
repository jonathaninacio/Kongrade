/**
 * Writes a file so that it is never half written. The new content first goes in another file, which then takes the
 * place of the old one. If the app stops before the end, the old file is still there.
 */

import { renameSync, writeFileSync } from "node:fs";

export function writeWholeFile(path: string, content: string | Uint8Array): void {
  const temporary = `${path}.saving`;
  writeFileSync(temporary, content);
  renameSync(temporary, path);
}
