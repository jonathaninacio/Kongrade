/**
 * Starts Kongrade Editor. This is its main program: it reads the game and writes the user's files, for the page of its
 * window that can do neither (editor/preload.cts). Each file of editor/main/ answers the requests of one subject.
 */

import { basename, join } from "node:path";
import { app, protocol } from "electron";
import { PAGE_SCHEME } from "../core/app/localOnly.ts";
import { EDITOR_FOLDER_NAME } from "../core/app/settingsPlace.ts";
import { errorMessage } from "../core/errorMessage.ts";
import { findGameInstallFolder } from "../core/game/gameInstallation.ts";
import { answerAiRequests } from "./main/aiLink.ts";
import { answerCatalogueRequests } from "./main/catalogueRequests.ts";
import { answerExportRequests } from "./main/exportRequests.ts";
import { answerGameRequests } from "./main/gameRequests.ts";
import { answerInGameTestRequests } from "./main/inGameTests.ts";
import { answerModFileRequests } from "./main/modFiles.ts";
import { tellProblem } from "./main/openGame.ts";
import { developerSetting, projectRoot } from "./main/program.ts";
import { answerSessionRequests } from "./main/sessionFiles.ts";
import { answerSettingsRequests, openInstallFolder } from "./main/settingsRequests.ts";
import { answerTestInstallRequests } from "./main/testInstalls.ts";
import { answerTextFileRequests } from "./main/textFiles.ts";
import { createWindow } from "./main/window.ts";
import { clearMarkedViewCache } from "./storage.ts";
import { moveOldAppFolder } from "./viewer/settings/appFolder.ts";

protocol.registerSchemesAsPrivileged([PAGE_SCHEME]);
chooseUserFolder();
// "Clear" was clicked for the cache of the 3D view. It can only be done now, before that cache is opened.
clearMarkedViewCache(app.getPath("userData"));
// Windows groups the windows of the taskbar by this name. The installer gives the same one to its shortcut.
app.setAppUserModelId("kongrade.editor");

answerGameRequests();
answerSettingsRequests();
answerModFileRequests();
answerCatalogueRequests();
answerTextFileRequests();
answerSessionRequests();
answerExportRequests();
answerTestInstallRequests();
answerInGameTestRequests();
answerAiRequests();

app.on("window-all-closed", () => app.quit());
app.whenReady().then(openEditor, (error: unknown) => {
  console.error(errorMessage(error));
  app.quit();
});

/** Chooses the folder where the editor keeps what is the user's: the catalogue, the caches, the state of the window. */
function chooseUserFolder(): void {
  const testFolder = developerSetting("BNZ_VIEWER_PROFILE");
  if (testFolder !== null) {
    app.setPath("userData", testFolder);
    return;
  }
  if (app.isPackaged) {
    // The name of an installed program is the installer's choice, but the folder is always the same.
    app.setPath("userData", join(app.getPath("appData"), EDITOR_FOLDER_NAME));
  }
  // The editor had another name before. What it kept under the old name moves to the new one.
  moveOldAppFolder(app.getPath("appData"), basename(app.getPath("userData")));
}

function openEditor(): void {
  try {
    const installFolder = findGameInstallFolder(projectRoot, process.env);
    if (installFolder !== null) {
      openInstallFolder(installFolder);
    }
  } catch (error: unknown) {
    tellProblem(errorMessage(error));
  }
  createWindow();
}
