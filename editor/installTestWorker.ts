/**
 * Installs a package for a test, in another thread, as Kongrade Patcher would: after the mandatory mod.
 *
 * The files of the game are only read, and the list of the patcher does not change. The result is thrown away, except
 * for "Test in game", which writes it in the "mods" folder of the recomp.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { applyBnzonPatches, type PatchProgress } from "../core/bnzon/applyPatches.ts";
import { errorMessage } from "../core/errorMessage.ts";
import { openGameInstallation } from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { startInGameTest } from "../patcher/install/inGameTest.ts";
import type { InstallItem } from "../patcher/library/installPlan.ts";
import { ModLibrary } from "../patcher/library/modLibrary.ts";
import type { TestInstallProgress, TestInstallResult } from "./viewer/checks/exportCheckTypes.ts";

export interface TestInstallInput {
  /** The folder of the recomp. */
  readonly installFolder: string;
  /** The folder of the mandatory mod. */
  readonly modatoryFolder: string;
  /** The package. */
  readonly bytes: Uint8Array;
  readonly fileName: string;
  /** True for "Test in game" (patcher/install/inGameTest.ts). */
  readonly inGame: boolean;
}

/** What the thread says: how far it is, then the result. */
export type TestInstallMessage = { readonly progress: TestInstallProgress } | { readonly result: TestInstallResult };

function testInstall(input: TestInstallInput, onProgress: (progress: TestInstallProgress) => void): TestInstallResult {
  const started = Date.now();
  try {
    const installed = install(input, onProgress);
    return { ok: true, seconds: secondsSince(started), ...installed };
  } catch (error: unknown) {
    return { ok: false, seconds: secondsSince(started), error: errorMessage(error) };
  }
}

function install(
  input: TestInstallInput,
  onProgress: (progress: TestInstallProgress) => void,
): { readonly files: number; readonly warnings: readonly string[] } {
  const installation = openGameInstallation(input.installFolder);
  if ("problem" in installation) {
    throw new Error(installation.problem);
  }
  const { files, mods } = applyBnzonPatches(modsToInstall(input), new RomfsReader(installation), readInstalledVersions(input.installFolder), (progress) =>
    onProgress(shownProgress(progress)),
  );
  if (input.inGame) {
    startInGameTest(installation.modsFolder, files);
  }
  return { files: files.size, warnings: mods.flatMap(({ name, warnings }) => warnings.map((warning) => `${name}: ${warning}`)) };
}

/** The mandatory mod, then the one to test. They go through a library of the patcher that is only made for the test. */
function modsToInstall({ modatoryFolder, bytes, fileName }: TestInstallInput): InstallItem[] {
  const folder = mkdtempSync(join(tmpdir(), "kongrade-install-test-"));
  try {
    const library = new ModLibrary(folder, modatoryFolder);
    // A risky mod can be tested too, whatever the mode of the patcher is.
    library.importMod({ name: fileName, bytes }, { riskyMode: true });
    return library.installPlan(library.readModatory(), { riskyMode: true });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function shownProgress({ fraction, step }: PatchProgress): TestInstallProgress {
  return { fraction, mod: step.kind === "mod" ? step.name : "" };
}

/** With one decimal. */
function secondsSince(started: number): number {
  return Math.round((Date.now() - started) / 100) / 10;
}

const port = parentPort;
if (port !== null) {
  const tell = (message: TestInstallMessage): void => port.postMessage(message);
  // ⚠️ `workerData` has no type of its own. Only editor/runTestInstall.ts starts this thread, with a
  // `TestInstallInput`.
  const input = workerData as TestInstallInput;
  tell({ result: testInstall(input, (progress) => tell({ progress })) });
}
