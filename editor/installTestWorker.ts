/**
 * Export's "Test install", in a worker thread: applying a mod takes tens of seconds, which would
 * freeze the editor's main process. The mod's .bnzmap is put in a library of its own, in a folder made for the test,
 * with the mandatory mod Kongrade Patcher ships; then the patches are applied as Install applies them
 * (core/bnzon/applyPatches.ts), on the user's game files, read only. Nothing is written to the game or to the
 * patcher's own library; the folder is removed after.
 *
 * In: `workerData` {installFolder, modatoryFolder, bytes, fileName}. Out: messages {progress} while it works, then
 * {result} (editor/viewer/exportCheckTypes.ts `TestInstallResult`).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { applyBnzonPatchSteps } from "../core/bnzon/applyPatches.ts";
import { openGameInstallation } from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { ModLibrary } from "../patcher/modLibrary.ts";
import { startInGameTest } from "../patcher/inGameTest.ts";
import type { TestInstallProgress, TestInstallResult } from "./viewer/exportCheckTypes.ts";

interface TestInstallInput {
  readonly installFolder: string;
  readonly modatoryFolder: string;
  readonly bytes: Uint8Array;
  readonly fileName: string;
  /** Test in game: the result is written as the "mods" folder, the user's own set aside (patcher/inGameTest.ts). */
  readonly inGame: boolean;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function testInstall(input: TestInstallInput, progress: (step: TestInstallProgress) => void): TestInstallResult {
  const started = Date.now();
  const seconds = (): number => Math.round((Date.now() - started) / 100) / 10;
  const folder = mkdtempSync(join(tmpdir(), "kongrade-install-test-"));
  try {
    const installation = openGameInstallation(input.installFolder);
    if ("problem" in installation) {
      return { ok: false, seconds: seconds(), error: installation.problem };
    }
    const library = new ModLibrary(folder, input.modatoryFolder);
    // A risky mod is tested too: the test says what Install would do with the risky mode on.
    library.importPackage(input.bytes, input.fileName, true);
    const items = library.installPlan(library.readModatory(), true).items;
    const steps = applyBnzonPatchSteps(
      items.map((item) => ({ name: item.name, patch: item.patch, assets: item.assets })),
      new RomfsReader(installation),
      readInstalledVersions(installation.installFolder),
    );
    for (;;) {
      const next = steps.next();
      if (next.done === true) {
        const warnings = next.value.mods.flatMap((mod) => mod.warnings.map((warning) => `${mod.name}: ${warning}`));
        if (input.inGame) {
          startInGameTest(installation.modsFolder, next.value.files);
        }
        return { ok: true, seconds: seconds(), files: next.value.files.size, warnings };
      }
      progress({ fraction: next.value.fraction, mod: next.value.step.kind === "mod" ? next.value.step.name : "" });
    }
  } catch (error: unknown) {
    return { ok: false, seconds: seconds(), error: messageOf(error) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const port = parentPort;
if (port !== null) {
  const result = testInstall(workerData as TestInstallInput, (progress) => port.postMessage({ progress }));
  port.postMessage({ result });
}
