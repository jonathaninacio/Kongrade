/**
 * Starts Kongrade Patcher, an app of its own beside the editor. This is its main program: it keeps the user's mods and
 * installs them, for the page of its window that can do neither (patcher/preload.cts). Each file of patcher/main/
 * answers the requests of one subject.
 */

import { join } from "node:path";
import { app, protocol } from "electron";
import { PAGE_SCHEME } from "../core/app/localOnly.ts";
import { PATCHER_FOLDER_NAME } from "../core/app/settingsPlace.ts";
import { errorMessage } from "../core/errorMessage.ts";
import { answerInstallRequests } from "./main/installRequests.ts";
import { answerLibraryRequests } from "./main/libraryRequests.ts";
import { openLibrary } from "./main/openLibrary.ts";
import { APP_NAME, developerSetting } from "./main/program.ts";
import { answerSettingsRequests } from "./main/settingsRequests.ts";
import { createWindow } from "./main/window.ts";

protocol.registerSchemesAsPrivileged([PAGE_SCHEME]);
app.setName(APP_NAME);
app.setPath("userData", developerSetting("BNZ_PATCHER_PROFILE") ?? join(app.getPath("appData"), PATCHER_FOLDER_NAME));
// Windows groups the windows of the taskbar by this name. The installer gives the same one to its shortcut.
app.setAppUserModelId("kongrade.patcher");

answerSettingsRequests();
answerLibraryRequests();
answerInstallRequests();

app.on("window-all-closed", () => app.quit());
app.whenReady().then(
  () => {
    openLibrary();
    createWindow();
  },
  (error: unknown) => {
    console.error(errorMessage(error));
    app.quit();
  },
);
