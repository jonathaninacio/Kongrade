/**
 * The patcher on the command line. It applies a mod or a patch to the game of the user, and writes the changed files in
 * a folder:
 * node core/cli/applyPatchCommand.ts <mod.bnzmap or patch.bnzon> <output folder>
 * ⚠️ The output folder is not the "mods" folder of the recomp, because the recomp stops the game when a file changes
 * there. Copy the files to "mods" when the game is closed.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBnzonPatch } from "../bnzon/applyPatch.ts";
import type { BnzonPatch } from "../bnzon/patchTypes.ts";
import { type PatchFile, readPatchFile } from "../bnzon/readPatchFile.ts";
import { errorMessage } from "../errorMessage.ts";
import { findGameInstallFolder, openGameInstallation } from "../game/gameInstallation.ts";
import { readInstalledVersions } from "../game/installedVersions.ts";
import { RomfsReader } from "../game/RomfsReader.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function readPatch(path: string): PatchFile {
  const mod = readPatchFile(path);
  if (mod.assets.size > 0) {
    console.log(`  The package holds ${mod.assets.size} asset file(s).`);
  }
  return mod;
}

function run(argumentsList: readonly string[]): number {
  const [patchPath, outputFolder] = argumentsList;
  if (patchPath === undefined || outputFolder === undefined) {
    console.error("Usage: node core/cli/applyPatchCommand.ts <mod.bnzmap | patch.bnzon> <output folder>");
    return 2;
  }
  const installFolder = findGameInstallFolder(projectRoot, process.env);
  if (installFolder === null) {
    console.error("No game installation found: set BNZ_RECOMP_INSTALL or create local-settings.json (see docs/DEVELOPER.md).");
    return 1;
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    console.error(installation.problem);
    return 1;
  }
  let patch: BnzonPatch;
  let assets: ReadonlyMap<string, Uint8Array>;
  try {
    ({ patch, assets } = readPatch(patchPath));
  } catch (error: unknown) {
    const reason = errorMessage(error);
    console.error(`Cannot use "${resolve(patchPath)}": ${reason}`);
    return 1;
  }
  const installed = readInstalledVersions(installation.installFolder);
  console.log(`Patch "${patch.name}" by ${patch.author}: ${patch.operations.length} operation(s).`);
  console.log(`  Made for: recomp ${patch.recompVersion}, game ${patch.gameVersion}.`);
  console.log(
    `  Installed: recomp ${installed.recompVersion ?? "(unknown)"}, game ${installed.gameVersion ?? "(unknown)"}.`,
  );
  const result = applyBnzonPatch(patch, new RomfsReader(installation), installed, assets);
  for (const warning of result.warnings) {
    console.warn(`  Warning: ${warning}`);
  }
  for (const line of result.report) {
    console.log(`  ${line}`);
  }
  for (const [gamePath, bytes] of result.files) {
    const target = join(outputFolder, ...gamePath.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    console.log(`Wrote ${gamePath} (${bytes.length} bytes).`);
  }
  return 0;
}

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error: unknown) {
  console.error(errorMessage(error));
  process.exitCode = 1;
}
