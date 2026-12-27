/**
 * Reads a mod from a file. The file is a package (.bnzmap), with a patch and its assets, or only a patch (.bnzon).
 */

import { readFileSync } from "node:fs";
import { readBnzmap } from "../bnzmap/bnzmapPackage.ts";
import { parseBnzon } from "./parseBnzon.ts";
import type { BnzonPatch } from "./patchTypes.ts";

const PACKAGE_EXTENSION = ".bnzmap";

export interface PatchFile {
  readonly patch: BnzonPatch;
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

export function readPatchFile(path: string): PatchFile {
  const bytes = readFileSync(path);
  if (path.toLowerCase().endsWith(PACKAGE_EXTENSION)) {
    const { patch, assets } = readBnzmap(bytes);
    return { patch, assets };
  }
  return { patch: parseBnzon(bytes.toString("utf-8")), assets: new Map() };
}
