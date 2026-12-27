/**
 * Builds a mod that can be installed by hand. It applies a patch to the installed game, and writes the changed files in
 * a folder. The contents of the folder go in the "mods" folder of the recomp, while the game is closed.
 * node tools/buildMod.ts <patch.bnzon or mod.bnzmap> <output folder>
 * The output folder is emptied first. No mod follows this one, so its exit tunnels are closed.
 */

import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { readPatchFile } from "../core/bnzon/readPatchFile.ts";
import { openInstalledGame } from "./support/installedGame.ts";
import { writeModFolder } from "./support/writeModFolder.ts";

const [patchPath, outputFolder] = process.argv.slice(2);
if (patchPath === undefined || outputFolder === undefined) {
  throw new Error("Usage: node tools/buildMod.ts <patch.bnzon or mod.bnzmap> <output folder>");
}
const { romfs, versions } = openInstalledGame();
const { patch, assets } = readPatchFile(patchPath);
const result = applyBnzonPatch(patch, romfs, versions, assets);
result.report.forEach((line) => console.log(line));
writeModFolder(result, outputFolder);
