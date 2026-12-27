/**
 * Installs the mods in another thread. A large mod takes half a minute, and the window would freeze all that time.
 */

import { parentPort, workerData } from "node:worker_threads";
import type { ModToApply } from "../../core/bnzon/applyPatches.ts";
import { errorMessage } from "../../core/errorMessage.ts";
import { openGameInstallation } from "../../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import { RomfsReader } from "../../core/game/RomfsReader.ts";
import type { InstallProgress } from "../patcherTypes.ts";
import { installMods, type InstallOutcome } from "./installMods.ts";

export interface InstallWorkerInput {
  /** The folder of the recomp. Its game files are only read. */
  readonly installFolder: string;
  readonly mods: readonly ModToApply[];
  readonly modsFolder: string;
}

/** What the thread says: how far it is, then how it ends. */
export type InstallWorkerMessage = { readonly progress: InstallProgress } | { readonly done: InstallOutcome } | { readonly error: string };

function install({ installFolder, mods, modsFolder }: InstallWorkerInput, tell: (message: InstallWorkerMessage) => void): InstallWorkerMessage {
  try {
    const installation = openGameInstallation(installFolder);
    if ("problem" in installation) {
      return { error: installation.problem };
    }
    const game = new RomfsReader(installation);
    const versions = readInstalledVersions(installFolder);
    return { done: installMods({ mods, game, versions, modsFolder }, (progress) => tell({ progress })) };
  } catch (error: unknown) {
    return { error: errorMessage(error) };
  }
}

const port = parentPort;
if (port !== null) {
  const tell = (message: InstallWorkerMessage): void => port.postMessage(message);
  // ⚠️ `workerData` has no type of its own. Only patcher/main/installRequests.ts starts this thread, with an
  // `InstallWorkerInput`.
  tell(install(workerData as InstallWorkerInput, tell));
}
