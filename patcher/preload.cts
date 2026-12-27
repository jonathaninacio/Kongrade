/**
 * The bridge between the window and the main program. The window gets `window.patcher`, which has the requests of
 * `PatcherApi` and nothing else.
 * It is a CommonJS file, because Electron accepts no other kind for the preload script of a protected window.
 */

import type { PatcherApi } from "./patcherTypes.ts";

const electron: typeof import("electron") = require("electron");

const api: PatcherApi = {
  status: () => electron.ipcRenderer.invoke("patcher:status"),
  importMod: () => electron.ipcRenderer.invoke("patcher:importMod"),
  finishImport: (choice) => electron.ipcRenderer.invoke("patcher:finishImport", choice),
  reorder: (map, ids) => electron.ipcRenderer.invoke("patcher:reorder", map, ids),
  removeMod: (id) => electron.ipcRenderer.invoke("patcher:removeMod", id),
  install: () => electron.ipcRenderer.invoke("patcher:install"),
  acceptDisclaimer: () => electron.ipcRenderer.invoke("patcher:acceptDisclaimer"),
  setRiskyMode: (on) => electron.ipcRenderer.invoke("patcher:setRiskyMode", on),
  setModatoryLeftOut: (leftOut) => electron.ipcRenderer.invoke("patcher:setModatoryLeftOut", leftOut),
  saveCopies: () => electron.ipcRenderer.invoke("patcher:saveCopies"),
  restoreSaves: (name) => electron.ipcRenderer.invoke("patcher:restoreSaves", name),
  chooseInstallFolder: () => electron.ipcRenderer.invoke("patcher:chooseInstallFolder"),
  openProjectPage: () => electron.ipcRenderer.invoke("patcher:openProjectPage"),
  onRefresh: (listener) => {
    electron.ipcRenderer.on("patcher:refresh", () => listener());
  },
  onInstallProgress: (listener) => {
    electron.ipcRenderer.on("patcher:installProgress", (_event, progress) => listener(progress));
  },
};

electron.contextBridge.exposeInMainWorld("patcher", api);
