/**
 * Kongrade Patcher, on the command line: applies a .bnzmap package or a .bnzon patch to the user's own game files, and writes the
 * changed files to an output folder, at their game paths.
 *
 *   node core/cli/applyPatchCommand.ts <creation.bnzmap | patch.bnzon> <output folder>
 *
 * The output folder is not the recomp's "mods" folder on purpose: the recomp stops the game if a file in "mods"
 * changes while it runs. Copy the output there when the game is closed.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBnzonPatch } from "../bnzon/applyPatch.ts";
import type { BnzonPatch } from "../bnzon/bnzonTypes.ts";
import { readPatchFile, type PatchFile } from "../bnzon/readPatchFile.ts";
import { findGameInstallFolder, openGameInstallation } from "../game/gameInstallation.ts";
import { readInstalledVersions } from "../game/installedVersions.ts";
import { RomfsReader } from "../game/RomfsReader.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
/** Reads a patch, and its asset files, from a .bnzmap package or a .bnzon file (which has none). */
function readPatch(path: string): PatchFile {
  const creation = readPatchFile(path);
  if (creation.assets.size > 0) {
    console.log(`  The package holds ${creation.assets.size} asset file(s).`);
  }
  return creation;
}

function run(argumentsList: readonly string[]): number {
  const [patchPath, outputFolder] = argumentsList;
  if (patchPath === undefined || outputFolder === undefined) {
    console.error("Usage: node core/cli/applyPatchCommand.ts <creation.bnzmap | patch.bnzon> <output folder>");
    return 2;
  }
  const installFolder = findGameInstallFolder(projectRoot, process.env);
  if (installFolder === null) {
    console.error("No game installation found: set BNZ_RECOMP_INSTALL or create local-settings.json (see README).");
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
    const reason = error instanceof Error ? error.message : String(error);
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
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
