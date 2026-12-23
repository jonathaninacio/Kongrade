/**
 * Between electron-builder's two steps (packaging/make.ts), on the program's folder: takes away the parts of Electron the
 * apps never use, and checks the files in "app.asar": the right ones, and every one the program loads.
 */

import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { programProblems } from "./programFiles.ts";
import { missingFiles } from "./reachedFiles.ts";

/** Chromium's WebGPU on Windows, about 26 MB: the editor draws with WebGL. */
const UNUSED_PARTS = ["dxcompiler.dll", "dxil.dll"];

interface AsarFolder {
  /** A file's bytes are `size` long, `offset` after the list. */
  readonly files: Readonly<Record<string, AsarFolder | { readonly size: number; readonly offset: string }>>;
}

/**
 * The files in an "app.asar", by their path. It starts with four numbers (the second leads to the files' bytes, the last is
 * the length of the list), then the list, then the bytes.
 */
export function asarFiles(bytes: Buffer): Map<string, Buffer> {
  const first = 8 + bytes.readUInt32LE(4);
  const length = bytes.readUInt32LE(12);
  const files = new Map<string, Buffer>();
  const walk = (folder: AsarFolder, start: string): void => {
    for (const [name, entry] of Object.entries(folder.files)) {
      if ("files" in entry) {
        walk(entry, `${start}${name}/`);
      } else {
        const at = first + Number(entry.offset);
        files.set(`${start}${name}`, bytes.subarray(at, at + entry.size));
      }
    }
  };
  walk(JSON.parse(bytes.toString("utf-8", 16, 16 + length)) as AsarFolder, "");
  return files;
}

/** Finishes the program's folder; an error names every file that is wrong. */
export function finishProgram(folder: string): void {
  for (const name of UNUSED_PARTS) {
    rmSync(join(folder, name), { force: true });
  }
  const files = asarFiles(readFileSync(join(folder, "resources", "app.asar")));
  const problems = [...programProblems([...files.keys()]), ...missingFiles((path) => files.get(path)?.toString("utf-8") ?? null)];
  if (existsSync(join(folder, "resources", "app"))) {
    problems.push('The folder "resources/app" must not be there.');
  }
  if (problems.length > 0) {
    throw new Error(`The program is not as it must be:\n${problems.join("\n")}`);
  }
}
