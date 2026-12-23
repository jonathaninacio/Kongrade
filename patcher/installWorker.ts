/**
 * Kongrade Patcher's Install, in a worker thread (the window froze for minutes while a big mod's
 * voxel pieces were built): the mods are applied on the user's game files, read only, and written as the recomp's
 * "mods" folder (patcher/installMods.ts), while the main process stays free to answer the window and move its bar.
 *
 * In: `workerData` (`InstallWorkerInput`). Out: messages (`InstallWorkerMessage`): {progress} while it works, then
 * {done} or {error}.
 */

import { parentPort, workerData } from "node:worker_threads";
import { openGameInstallation } from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { installModsWithProgress, type InstallWorkerInput, type InstallWorkerMessage } from "./installMods.ts";

async function install(input: InstallWorkerInput, send: (message: InstallWorkerMessage) => void): Promise<void> {
  try {
    const installation = openGameInstallation(input.installFolder);
    if ("problem" in installation) {
      send({ error: installation.problem });
      return;
    }
    const outcome = await installModsWithProgress(
      input.items,
      new RomfsReader(installation),
      readInstalledVersions(installation.installFolder),
      input.modsFolder,
      (progress) => send({ progress }),
    );
    send({ done: { files: outcome.result.files.size, setAside: outcome.setAside } });
  } catch (error: unknown) {
    send({ error: error instanceof Error ? error.message : String(error) });
  }
}

const port = parentPort;
if (port !== null) {
  await install(workerData as InstallWorkerInput, (message) => port.postMessage(message));
}
