/**
 * Reads a creation from a file: a .bnzmap package (a patch and its asset files) or a plain .bnzon patch (no assets).
 */

import { readFileSync } from "node:fs";
import { readBnzmap } from "../bnzmap/bnzmapPackage.ts";
import type { BnzonPatch } from "./bnzonTypes.ts";
import { parseBnzon } from "./parseBnzon.ts";

const PACKAGE_EXTENSION = ".bnzmap";

export interface PatchFile {
  readonly patch: BnzonPatch;
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

export function readPatchFile(path: string): PatchFile {
  const bytes = readFileSync(path);
  if (path.toLowerCase().endsWith(PACKAGE_EXTENSION)) {
    const creation = readBnzmap(bytes);
    return { patch: creation.patch, assets: creation.assets };
  }
  return { patch: parseBnzon(bytes.toString("utf-8")), assets: new Map() };
}
