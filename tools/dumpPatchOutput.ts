/**
 * Development check (not a project test): applies a patch and writes every output file, decompressed, to a folder, so
 * it can be compared with the files of the old Python prototype.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { readSarc } from "../core/formats/sarc.ts";
import { decompressZstd } from "../core/formats/zstd.ts";
import { openConfiguredRomfs } from "../tests/support/gameFiles.ts";

const [patchPath, outputFolder] = process.argv.slice(2);
if (patchPath === undefined || outputFolder === undefined) throw new Error("usage: dumpPatchOutput <patch> <folder>");
const configured = openConfiguredRomfs();
if ("skipReason" in configured) throw new Error(configured.skipReason);
const result = applyBnzonPatch(parseBnzon(readFileSync(patchPath, "utf-8")), configured.romfs);
for (const [gamePath, stored] of result.files) {
  const data = gamePath.endsWith(".zs") ? decompressZstd(stored) : stored;
  const target = join(outputFolder, ...gamePath.split("/"));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  if (gamePath.includes(".alsarc") || gamePath.endsWith(".pack.zs")) {
    for (const [member, bytes] of readSarc(data).files) {
      const memberTarget = join(`${target}.members`, ...member.split("/"));
      mkdirSync(dirname(memberTarget), { recursive: true });
      writeFileSync(memberTarget, bytes);
    }
  }
}
console.log([...result.files.keys()].join("\n"));
