/**
 * The file of the user's own builds (the catalogue's "My builds", editor/viewer/myBuilds.ts), in the user's own folder:
 * read and written whole by the editor's main process, read by the AI's tools without the window.
 */

import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { buildsFile, readBuilds, type Build } from "./viewer/myBuilds.ts";

function readFile(path: string): ReturnType<typeof readBuilds> {
  if (!existsSync(path)) {
    return { builds: [], left: 0 };
  }
  try {
    return readBuilds(JSON.parse(readFileSync(path, "utf-8")));
  } catch {
    return { builds: [], left: 1 };
  }
}

/** The builds kept in `path` that can be read (none when there is no file). */
export function readBuildsFile(path: string): readonly Build[] {
  return readFile(path).builds;
}

/**
 * Keeps the builds, those of the expected shape only, and answers them as they were written; written whole, then put in
 * place. A file with builds this version cannot read is copied beside first ("….unread"): they are not lost.
 */
export function writeBuildsFile(path: string, builds: unknown): readonly Build[] {
  const checked = readBuilds(builds).builds;
  if (readFile(path).left > 0) {
    copyFileSync(path, `${path}.unread`);
  }
  const temporary = `${path}.saving`;
  writeFileSync(temporary, buildsFile(checked), "utf-8");
  renameSync(temporary, path);
  return checked;
}
