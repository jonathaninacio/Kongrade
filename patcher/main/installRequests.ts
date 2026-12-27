/**
 * Answers "Install": the mods of the list are applied on the user's own game files, and the result is written in the
 * "mods" folder of the recomp.
 */

import { Worker } from "node:worker_threads";
import type { WebContents } from "electron";
import { gameRunning } from "../../core/app/gameProgram.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { decodeBwav } from "../../core/formats/decodeBwav.ts";
import { type GameInstallation, isInstallFolder, openGameInstallation } from "../../core/game/gameInstallation.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import { inGameTestRunning } from "../install/inGameTest.ts";
import type { InstallOutcome } from "../install/installMods.ts";
import type { InstallWorkerInput, InstallWorkerMessage } from "../install/installWorker.ts";
import type { InstallProgress, InstallReport, SuccessSound } from "../patcherTypes.ts";
import { copySaves } from "../saves/saveCopies.ts";
import { requireLibrary } from "./openLibrary.ts";
import { onRequest } from "./requests.ts";
import { findInstallFolder, isSet, modatoryLeftOut } from "./settings.ts";
import { currentStatus, orRefusal } from "./status.ts";

/** The sound of the game that the page plays after an install that worked: a short cry of joy. */
const SUCCESS_SOUND = "Sound/Resource/Stream/Pv_TalkBanana_02.bwav";

export function answerInstallRequests(): void {
  onRequest("install", ({ sender }) => orRefusal(() => install(sender)));
}

async function install(page: WebContents): Promise<InstallReport> {
  const library = requireLibrary();
  const installation = await readyInstallation();
  const mods = library.installPlan(modatoryLeftOut() ? null : library.readModatory(), { riskyMode: isSet("riskyMode") });
  copySavesFirst(installation.installFolder);
  const { installFolder, modsFolder } = installation;
  const { files, setAside } = await installInWorker({ installFolder, mods, modsFolder }, (progress) => {
    if (!page.isDestroyed()) {
      page.send("patcher:installProgress", progress);
    }
  });
  library.recordInstalled(mods);
  return { status: await currentStatus(), installed: mods.map(({ name }) => name), files, setAside, successSound: readSuccessSound(installation) };
}

/** The game to install in. Stops when something must be done before. */
async function readyInstallation(): Promise<GameInstallation> {
  if (!isSet("disclaimerAccepted")) {
    throw new Error('Read the disclaimer first: in Parameters, at Disclaimer, then click "I have read and I accept".');
  }
  const installFolder = findInstallFolder();
  if (installFolder === null || !isInstallFolder(installFolder)) {
    throw new Error("Choose the recomp's install folder in Parameters first.");
  }
  if (await gameRunning()) {
    throw new Error("The game is open: close it, then install.");
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    throw new Error(installation.problem);
  }
  if (inGameTestRunning(installation.modsFolder)) {
    throw new Error("Kongrade Editor is testing a mod in the game: close the game, wait until the editor puts your mods back, then install.");
  }
  return installation;
}

/** Nothing is installed without a copy of the user's saves. */
function copySavesFirst(installFolder: string): void {
  try {
    copySaves(installFolder, "install");
  } catch (error: unknown) {
    throw new Error(`Your saves could not be copied, so nothing was installed: ${errorMessage(error)}`);
  }
}

/**
 * Installs in another thread (patcher/install/installWorker.ts): the work would freeze the window for half a minute.
 */
function installInWorker(input: InstallWorkerInput, onProgress: (progress: InstallProgress) => void): Promise<InstallOutcome> {
  const worker = new Worker(new URL("../install/installWorker.js", import.meta.url), { workerData: input });
  return new Promise((resolve, reject) => {
    worker.on("message", (message: InstallWorkerMessage) => {
      if ("progress" in message) {
        onProgress(message.progress);
      } else if ("done" in message) {
        resolve(message.done);
      } else {
        reject(new Error(message.error));
      }
    });
    worker.on("error", reject);
    // A thread that already gave its result also ends here. This error then changes nothing.
    worker.on("exit", (code) => reject(new Error(`The install stopped before its end (code ${code}).`)));
  });
}

/** Read from the user's own game: Kongrade ships no file of it. Null when it cannot be read, and nothing is played. */
function readSuccessSound(installation: GameInstallation): SuccessSound | null {
  try {
    const files = new RomfsReader(installation);
    return files.has(SUCCESS_SOUND) ? decodeBwav(files.readFile(SUCCESS_SOUND)) : null;
  } catch {
    return null;
  }
}
