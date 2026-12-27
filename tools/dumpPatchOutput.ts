/**
 * Applies a patch and writes every changed file in a folder, not compressed. The archives are also written member by
 * member. Two versions of the code can so be compared.
 * node tools/dumpPatchOutput.ts <patch.bnzon or mod.bnzmap> <output folder>
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { readPatchFile } from "../core/bnzon/readPatchFile.ts";
import { readSarc } from "../core/formats/sarc.ts";
import { decompressZstd } from "../core/formats/zstd.ts";
import { openInstalledGame } from "./support/installedGame.ts";

function writeAt(folder: string, gamePath: string, data: Uint8Array): void {
  const target = join(folder, ...gamePath.split("/"));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}

const [patchPath, outputFolder] = process.argv.slice(2);
if (patchPath === undefined || outputFolder === undefined) {
  throw new Error("Usage: node tools/dumpPatchOutput.ts <patch.bnzon or mod.bnzmap> <output folder>");
}
const { patch, assets } = readPatchFile(patchPath);
const { files } = applyBnzonPatch(patch, openInstalledGame().romfs, null, assets);
for (const [gamePath, stored] of files) {
  const data = gamePath.endsWith(".zs") ? decompressZstd(stored) : stored;
  writeAt(outputFolder, gamePath, data);
  if (gamePath.includes(".alsarc") || gamePath.endsWith(".pack.zs")) {
    readSarc(data).files.forEach((bytes, member) => writeAt(join(outputFolder, `${gamePath}.members`), member, bytes));
  }
  console.log(gamePath);
}
