/**
 * Builds an installable mod from a patch: applies a .bnzon to the installed game and writes the changed game files at
 * their game paths in a folder, whose content goes into the recomp's "mods" folder (with the game closed).
 *
 *   node tools/buildMod.ts <patch.bnzon or mod.bnzmap> <output folder>
 *
 * The output folder is emptied first. A mod alone is the last of its list: its declared tunnels are plugged.
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { readBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import { findGameInstallFolder, openGameInstallation } from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function run(argumentsList: readonly string[]): number {
  const [patchPath, outputFolder] = argumentsList;
  if (patchPath === undefined || outputFolder === undefined) {
    console.error("Usage: node tools/buildMod.ts <patch.bnzon or mod.bnzmap> <output folder>");
    return 2;
  }
  const installFolder = findGameInstallFolder(projectRoot, process.env);
  if (installFolder === null) {
    console.error("No game installation found.");
    return 1;
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    console.error(installation.problem);
    return 1;
  }
  const installed = readInstalledVersions(installation.installFolder);
  const { patch, assets } = patchPath.toLowerCase().endsWith(".bnzmap")
    ? readBnzmap(readFileSync(patchPath))
    : { patch: parseBnzon(readFileSync(patchPath, "utf-8")), assets: new Map<string, Uint8Array>() };
  const result = applyBnzonPatch(patch, new RomfsReader(installation), installed, assets);
  for (const line of result.report) {
    console.log(line);
  }
  rmSync(outputFolder, { recursive: true, force: true });
  for (const [gamePath, data] of result.files) {
    const target = join(outputFolder, ...gamePath.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  for (const warning of result.warnings) {
    console.warn(`warning: ${warning}`);
  }
  console.log(`${result.files.size} files written to ${outputFolder}.`);
  return 0;
}

process.exitCode = run(process.argv.slice(2));
