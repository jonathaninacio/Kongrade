/**
 * Answers the requests of the Parameters page: the settings, the folder of the game, the storage and the AI apps.
 */

import { dirname, join } from "node:path";
import { app, BrowserWindow, clipboard, dialog, shell } from "electron";
import { PROJECT_PAGE } from "../../core/about/about.ts";
import { PATCHER_FOLDER_NAME } from "../../core/app/settingsPlace.ts";
import { isInstallFolder } from "../../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import { isOneOf } from "../../core/lists.ts";
import { aiAppsView, changeAiAppLink } from "../ai/appLinks/aiAppLinks.ts";
import { serverStart } from "../ai/appLinks/editorEntry.ts";
import { userPlaces } from "../ai/appLinks/userPlaces.ts";
import { clearStorage, measureStorage } from "../storage.ts";
import { AI_APPS, type AiAppsView } from "../viewer/aiLink/aiAppTypes.ts";
import type { SettingsView } from "../viewer/settings/appSettings.ts";
import { changeInterfaceSettings } from "../viewer/settings/readAppSettings.ts";
import { CLEARABLE_PARTS, type StorageView } from "../viewer/settings/storageTypes.ts";
import { maxSamplesOf } from "../viewer/settings/terrainDetail.ts";
import { resumeInGameTest } from "./inGameTests.ts";
import { openGame, tellProblem, useInstallFolder, viewerStatus } from "./openGame.ts";
import { APP_VERSION, projectRoot } from "./program.ts";
import { onRequest } from "./requests.ts";
import { currentSettings, rememberSettings, settingsPath } from "./settings.ts";

function settingsView(): SettingsView {
  const recompInstallFolder = viewerStatus().installFolder;
  const { recompVersion, gameVersion } = recompInstallFolder === null ? { recompVersion: null, gameVersion: null } : readInstalledVersions(recompInstallFolder);
  return { settings: currentSettings(), recompInstallFolder, about: { appVersion: APP_VERSION, recompVersion, gameVersion } };
}

/** Shows the whole page larger or smaller, as the user chose. */
export function applyInterfaceSize(window: BrowserWindow): void {
  window.webContents.setZoomFactor(currentSettings().interfaceSize / 100);
}

/**
 * Opens the game of a folder. If a test in game was interrupted there, the user's mods come back once the game is
 * closed.
 */
export function openInstallFolder(folder: string): void {
  useInstallFolder(folder);
  if (openGame() !== null) {
    resumeInGameTest(folder);
  }
}

/** The space that Kongrade takes on the computer. */
function storageView(): Promise<StorageView> {
  const editorFolder = app.getPath("userData");
  return measureStorage({
    editorFolder,
    patcherFolder: join(dirname(editorFolder), PATCHER_FOLDER_NAME),
    settingsFile: settingsPath(),
    programs: programPlaces(),
  });
}

/** Where the program itself is. An AppImage is one file, and it says where it is when it starts. */
function programPlaces(): string[] {
  const appImage = process.env["APPIMAGE"] ?? "";
  if (appImage !== "") {
    return [appImage];
  }
  const programFolder = dirname(process.execPath);
  return app.isPackaged ? [programFolder] : [programFolder, join(projectRoot, "build")];
}

/** The AI apps that can use the editor, and whether each one is linked to it. */
function aiApps(): AiAppsView {
  return aiAppsView(userPlaces(process.env, app.getPath("home")), serverStart(process.execPath, projectRoot));
}

export function answerSettingsRequests(): void {
  onRequest("settings", () => settingsView());

  onRequest("changeSettings", ({ sender }, change) => {
    const { saveFolder: _onlyADialogChangesIt, ...changed } = changeInterfaceSettings(currentSettings(), change);
    rememberSettings(changed);
    const window = BrowserWindow.fromWebContents(sender);
    if (window !== null) {
      applyInterfaceSize(window);
    }
    openGame()?.session.setMaxSamples(maxSamplesOf(changed.terrainDetail));
    return settingsView();
  });

  onRequest("chooseInstallFolder", async () => {
    const { filePaths } = await dialog.showOpenDialog({ properties: ["openDirectory"], title: "Recomp install folder" });
    const [folder] = filePaths;
    if (folder === undefined) {
      return viewerStatus();
    }
    if (!isInstallFolder(folder)) {
      return tellProblem(`"${folder}" is not a recomp install folder (it has no romfs/index.json).`);
    }
    rememberSettings({ recompInstallFolder: folder });
    openInstallFolder(folder);
    return viewerStatus();
  });

  onRequest("storage", () => storageView());

  onRequest("clearStorage", async (_request, part) => {
    if (!isOneOf(CLEARABLE_PARTS, part)) {
      throw new Error("Not a cache that can be cleared.");
    }
    await clearStorage(app.getPath("userData"), part);
    return storageView();
  });

  onRequest("aiApps", () => aiApps());

  onRequest("linkAiApp", async (_request, which, link) => {
    if (!isOneOf(AI_APPS, which) || typeof link !== "boolean") {
      throw new Error("Not an AI app the editor links to.");
    }
    await changeAiAppLink(which, userPlaces(process.env, app.getPath("home")), link ? serverStart(process.execPath, projectRoot) : null, process.env);
    return aiApps();
  });

  onRequest("copyAiSettings", () => clipboard.writeText(aiApps().settings));

  // The page never gives the address: the only one that can be opened is written in Kongrade.
  onRequest("openProjectPage", () => shell.openExternal(PROJECT_PAGE));
}
