/**
 * "Test in game": the mod is installed in the place of the user's "mods" folder, and the game starts. Once the game is
 * closed, the user's folder comes back (patcher/install/inGameTest.ts). The page hears each step.
 */

import { spawn } from "node:child_process";
import { join } from "node:path";
import { BrowserWindow, type WebContents } from "electron";
import { GAME_PROGRAM, gameRunning } from "../../core/app/gameProgram.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { endInGameTest, inGameTestRunning } from "../../patcher/install/inGameTest.ts";
import { copySaves } from "../../patcher/saves/saveCopies.ts";
import type { InGameTestState, TestInstallResult } from "../viewer/checks/exportCheckTypes.ts";
import type { ExportPackage } from "../viewer/package/exportPackage.ts";
import { packageToExport } from "./exportRequests.ts";
import { viewerStatus } from "./openGame.ts";
import { onFileRequest, onRequest } from "./requests.ts";
import { testInstall } from "./testInstalls.ts";

const WATCH_EVERY_MS = 3000;
/** A game that has not started after this time will not start. */
const START_WITHIN_MS = 60_000;

let state: InGameTestState = { kind: "idle" };
/** Looks from time to time whether the game is closed. Null when no test runs. */
let watch: ReturnType<typeof setInterval> | null = null;

export function answerInGameTestRequests(): void {
  onFileRequest("exportTestInGame", ({ sender }, patchText, assets) => testInGame(sender, () => packageToExport(patchText, assets)));
  onRequest("inGameTestState", () => state);
  onRequest("inGameTestRestore", () => restoreNow());
}

/** Goes on with a test that was running when the editor was closed. */
export function resumeInGameTest(installFolder: string): void {
  const modsFolder = join(installFolder, "mods");
  if (watch === null && inGameTestRunning(modsFolder)) {
    tellState({ kind: "playing" });
    watchGame(modsFolder, true);
  }
}

async function testInGame(page: WebContents, packageToTest: () => ExportPackage): Promise<void> {
  const { installFolder } = viewerStatus();
  if (installFolder === null) {
    throw new Error("Choose the recomp's folder in Parameters first.");
  }
  const modsFolder = join(installFolder, "mods");
  if (inGameTestRunning(modsFolder)) {
    throw new Error("A test in game is already running: close the game first.");
  }
  if (await gameRunning()) {
    throw new Error("The game is open: close it, then test in game.");
  }
  try {
    copySaves(installFolder, "testInGame");
  } catch (error: unknown) {
    throw new Error(`Your saves could not be copied, so the test did not start: ${errorMessage(error)}`);
  }
  tellState({ kind: "installing" });
  const installed = await installForTest(page, packageToTest);
  if (installed.ok) {
    startGame(installFolder, modsFolder);
  } else {
    failTest(modsFolder, installed.error);
  }
}

/** The page is told that the install runs, so it must also be told how it ends: an error is a result here. */
async function installForTest(page: WebContents, packageToTest: () => ExportPackage): Promise<TestInstallResult> {
  try {
    return await testInstall(page, packageToTest(), true);
  } catch (error: unknown) {
    return { ok: false, seconds: 0, error: errorMessage(error) };
  }
}

function startGame(installFolder: string, modsFolder: string): void {
  const failed = (error: unknown): void => {
    stopWatching();
    failTest(modsFolder, `The game could not be launched: ${errorMessage(error)}`);
  };
  tellState({ kind: "playing" });
  watchGame(modsFolder, false);
  try {
    const game = spawn(join(installFolder, GAME_PROGRAM), [], { cwd: installFolder, detached: true, stdio: "ignore" });
    game.on("error", failed);
    // The game stays open when the editor is closed.
    game.unref();
  } catch (error: unknown) {
    // Windows says some problems at once, and the others later with the event above.
    failed(error);
  }
}

function failTest(modsFolder: string, error: string): void {
  if (!putModsBack(modsFolder)) {
    watchGame(modsFolder, true);
  }
  tellState({ kind: "failed", error });
}

/** Puts the user's "mods" folder back. False when a file of the test is still in use. */
function putModsBack(modsFolder: string): boolean {
  try {
    endInGameTest(modsFolder);
    return true;
  } catch (error: unknown) {
    console.error(`The mods folder could not be put back yet: ${errorMessage(error)}`);
    return false;
  }
}

/** Puts the user's folder back once the game is closed. `seenOpen` says that the game was already seen open. */
function watchGame(modsFolder: string, seenOpen: boolean): void {
  stopWatching();
  const startedAt = Date.now();
  let wasOpen = seenOpen;
  let looking = false;
  const look = async (): Promise<void> => {
    const open = await gameRunning();
    wasOpen ||= open;
    const mayStillStart = !wasOpen && Date.now() - startedAt < START_WITHIN_MS;
    // A folder that cannot be put back yet is tried again at the next look.
    if (watch !== null && !open && !mayStillStart && putModsBack(modsFolder)) {
      stopWatching();
      if (state.kind !== "failed") {
        tellState({ kind: "restored" });
      }
    }
  };
  watch = setInterval(() => {
    if (!looking) {
      looking = true;
      void look().finally(() => (looking = false));
    }
  }, WATCH_EVERY_MS);
}

function stopWatching(): void {
  if (watch !== null) {
    clearInterval(watch);
    watch = null;
  }
}

/** "Restore now": puts the user's folder back without waiting for the next look. */
async function restoreNow(): Promise<void> {
  const { installFolder } = viewerStatus();
  if (installFolder === null) {
    return;
  }
  if (await gameRunning()) {
    throw new Error("The game is still open: close it first.");
  }
  stopWatching();
  endInGameTest(join(installFolder, "mods"));
  tellState({ kind: "restored" });
}

function tellState(next: InGameTestState): void {
  state = next;
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send("viewer:inGameTest", next);
  }
}
