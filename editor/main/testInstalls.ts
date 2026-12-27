/**
 * Answers the Export page's "Test install", and does the install that comes before a test in the game.
 */

import { join } from "node:path";
import type { WebContents } from "electron";
import { runTestInstall } from "../runTestInstall.ts";
import type { TestInstallResult } from "../viewer/checks/exportCheckTypes.ts";
import { type ExportPackage, exportPackageBytes, packageFileName } from "../viewer/package/exportPackage.ts";
import { packageToExport } from "./exportRequests.ts";
import { openGame } from "./openGame.ts";
import { projectRoot } from "./program.ts";
import { onFileRequest } from "./requests.ts";

/** The folder of the mandatory mod that Kongrade Patcher ships. */
const MODATORY_FOLDER = join(projectRoot, "patcher", "modatory");

export function answerTestInstallRequests(): void {
  onFileRequest("exportTestInstall", ({ sender }, patchText, assets) => testInstall(sender, packageToExport(patchText, assets), false));
}

/**
 * Installs the package. Nothing is written in the game, unless the test is `inGame`: the result then takes the place of
 * the "mods" folder (patcher/install/inGameTest.ts). The page hears how far the install is.
 */
export async function testInstall(page: WebContents, toInstall: ExportPackage, inGame: boolean): Promise<TestInstallResult> {
  const installFolder = openGame()?.installFolder;
  if (installFolder === undefined) {
    throw new Error("Choose the recomp's folder in Parameters first: the test install reads the game's files.");
  }
  const input = { installFolder, modatoryFolder: MODATORY_FOLDER, bytes: exportPackageBytes(toInstall), fileName: packageFileName(toInstall), inGame };
  return await runTestInstall(input, (progress) => {
    if (!page.isDestroyed()) {
      page.send("viewer:testInstallProgress", progress);
    }
  });
}
