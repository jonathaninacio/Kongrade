/**
 * The window of the editor. It only shows the editor's own page, which has no access to the files of the computer.
 */

import { join } from "node:path";
import { BrowserWindow } from "electron";
import { keepLocal } from "../../core/app/localOnly.ts";
import { startAiLink } from "./aiLink.ts";
import { PAGE, projectRoot } from "./program.ts";
import { applyInterfaceSize } from "./settingsRequests.ts";

export function createWindow(): void {
  const window = new BrowserWindow({
    width: 1500,
    height: 950,
    title: "Kongrade Editor",
    icon: join(projectRoot, "editor", "icon", process.platform === "win32" ? "app-icon.ico" : "app-icon.png"),
    backgroundColor: "#1d2026",
    webPreferences: {
      preload: join(projectRoot, "build", "editor", "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Its dictionaries would be downloaded, and the editor never goes online.
      spellcheck: false,
    },
  });
  window.removeMenu();
  // The page cannot lead to another page, nor open another window.
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  keepLocal(window.webContents.session, projectRoot, "editor");
  window.webContents.on("did-finish-load", () => applyInterfaceSize(window));
  // What the AI asked before the page listens would be lost, and the AI would wait for ever.
  window.webContents.once("did-finish-load", () => startAiLink(window));
  void window.loadURL(PAGE);
}
