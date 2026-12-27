/**
 * Answers the requests of the Parameters page: the folder of the game, the disclaimer, the risky mode and the copies of
 * the saves.
 */

import { dialog, shell } from "electron";
import { PROJECT_PAGE } from "../../core/about/about.ts";
import { gameRunning } from "../../core/app/gameProgram.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { isInstallFolder } from "../../core/game/gameInstallation.ts";
import type { SaveCopyView } from "../patcherTypes.ts";
import { listSaveCopies, restoreSaves } from "../saves/saveCopies.ts";
import { onRequest } from "./requests.ts";
import { findInstallFolder, isSet, rememberSettings } from "./settings.ts";
import { currentStatus, doThenStatus, orRefusal } from "./status.ts";

export function answerSettingsRequests(): void {
  onRequest("status", () => currentStatus());
  onRequest("chooseInstallFolder", () => doThenStatus(chooseInstallFolder));
  onRequest("acceptDisclaimer", () => doThenStatus(() => rememberSettings({ disclaimerAccepted: true })));
  onRequest("setRiskyMode", (_request, on) => doThenStatus(() => setRiskyMode(on)));
  onRequest("setModatoryLeftOut", (_request, leftOut) => doThenStatus(() => setModatoryLeftOut(leftOut)));
  onRequest("saveCopies", () =>
    orRefusal(() => {
      const installFolder = findInstallFolder();
      return installFolder === null ? [] : listSaveCopies(installFolder);
    }),
  );
  onRequest("restoreSaves", (_request, name) => orRefusal(() => putSavesBack(name)));
  // The page never gives the address: the only one that can be opened is written in Kongrade.
  onRequest("openProjectPage", () => shell.openExternal(PROJECT_PAGE));
}

async function chooseInstallFolder(): Promise<void> {
  const { filePaths } = await dialog.showOpenDialog({ properties: ["openDirectory"], title: "Recomp install folder" });
  const [folder] = filePaths;
  if (folder === undefined) {
    return;
  }
  if (!isInstallFolder(folder)) {
    throw new Error(`"${folder}" is not a recomp install folder (it has no romfs/index.json).`);
  }
  rememberSettings({ recompInstallFolder: folder });
}

function setRiskyMode(on: JsonValue | undefined): void {
  if (typeof on !== "boolean") {
    throw new Error("The risky mode is on or off.");
  }
  // Out of the risky mode, the mandatory mod is always installed again.
  rememberSettings(on ? { riskyMode: true } : { riskyMode: false, modatoryLeftOut: false });
}

function setModatoryLeftOut(leftOut: JsonValue | undefined): void {
  if (typeof leftOut !== "boolean") {
    throw new Error("The mandatory mod is left out or not.");
  }
  if (leftOut && !isSet("riskyMode")) {
    throw new Error("Only the risky mode (Parameters, About) can leave the mandatory mod out of the install.");
  }
  rememberSettings({ modatoryLeftOut: leftOut });
}

/** Puts a copy of the saves back in the game. Answers the copies that there are then. */
async function putSavesBack(name: JsonValue | undefined): Promise<SaveCopyView[]> {
  const installFolder = findInstallFolder();
  if (installFolder === null || typeof name !== "string") {
    throw new Error("Choose the recomp's install folder in Parameters first.");
  }
  if (await gameRunning()) {
    throw new Error("The game is open: close it, then put your saves back.");
  }
  restoreSaves(installFolder, name);
  return listSaveCopies(installFolder);
}
