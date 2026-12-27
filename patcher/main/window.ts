/**
 * The window of the patcher. It only shows the patcher's own page, which has no access to the files of the computer.
 */

import { join } from "node:path";
import { BrowserWindow } from "electron";
import { keepLocal } from "../../core/app/localOnly.ts";
import { APP_NAME, PAGE, projectRoot } from "./program.ts";

export function createWindow(): void {
  const window = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 760,
    minHeight: 480,
    title: APP_NAME,
    icon: join(projectRoot, "patcher", "icon", process.platform === "win32" ? "app-icon.ico" : "app-icon.png"),
    backgroundColor: "#eef0f3",
    webPreferences: {
      preload: join(projectRoot, "build", "patcher", "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Its dictionaries would be downloaded, and the patcher never goes online.
      spellcheck: false,
    },
  });
  window.removeMenu();
  // The page cannot lead to another page, nor open another window.
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  keepLocal(window.webContents.session, projectRoot, "patcher");
  // The game may have been opened or closed while the user was elsewhere, so the page asks for the status again.
  window.on("focus", () => window.webContents.send("patcher:refresh"));
  void window.loadURL(PAGE);
}
