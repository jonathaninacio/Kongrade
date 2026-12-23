/**
 * The bridge between the viewer window and the main process: the window gets `window.viewer`, with only the requests
 * of `ViewerApi`. It is a CommonJS file because Electron's sandboxed preload scripts must be.
 */

import type { ViewerApi } from "./viewer/sceneData.ts";

const electron: typeof import("electron") = require("electron");

const api: ViewerApi = {
  status: () => electron.ipcRenderer.invoke("viewer:status"),
  worlds: () => electron.ipcRenderer.invoke("viewer:worlds"),
  sinkholes: () => electron.ipcRenderer.invoke("viewer:sinkholes"),
  voxelFields: (heights) => electron.ipcRenderer.invoke("viewer:voxelFields", heights),
  sublayers: (stage, scenario) => electron.ipcRenderer.invoke("viewer:sublayers", stage, scenario),
  captureResources: (owners) => electron.ipcRenderer.invoke("viewer:captureResources", owners),
  modifierTerrain: () => electron.ipcRenderer.invoke("viewer:modifierTerrain"),
  settings: () => electron.ipcRenderer.invoke("viewer:settings"),
  changeSettings: (change) => electron.ipcRenderer.invoke("viewer:changeSettings", change),
  storage: () => electron.ipcRenderer.invoke("viewer:storage"),
  clearStorage: (part) => electron.ipcRenderer.invoke("viewer:clearStorage", part),
  chooseInstallFolder: () => electron.ipcRenderer.invoke("viewer:chooseInstallFolder"),
  aiApps: () => electron.ipcRenderer.invoke("viewer:aiApps"),
  linkAiApp: (app, link) => electron.ipcRenderer.invoke("viewer:linkAiApp", app, link),
  copyAiSettings: () => electron.ipcRenderer.invoke("viewer:copyAiSettings"),
  openProjectPage: () => electron.ipcRenderer.invoke("viewer:openProjectPage"),
  choosePatch: () => electron.ipcRenderer.invoke("viewer:choosePatch"),
  saveMod: (path, details, moves) => electron.ipcRenderer.invoke("viewer:saveMod", path, details, moves),
  openScene: (request) => electron.ipcRenderer.invoke("viewer:openScene", request),
  pieceMesh: (geometry) => electron.ipcRenderer.invoke("viewer:pieceMesh", geometry),
  terrainPreview: (jobs) => electron.ipcRenderer.invoke("viewer:terrainPreview", jobs),
  onBakeProgress: (listener) => {
    electron.ipcRenderer.on("viewer:bakeProgress", (_event, share: unknown) => {
      if (typeof share === "number" && Number.isFinite(share)) {
        listener(share);
      }
    });
  },
  objectModel: (name, level) => electron.ipcRenderer.invoke("viewer:objectModel", name, level),
  voxelNpcModel: (actor, stage) => electron.ipcRenderer.invoke("viewer:voxelNpcModel", actor, stage),
  assetShapes: (stage, scenario, elements) => electron.ipcRenderer.invoke("viewer:assetShapes", stage, scenario, elements),
  npcTexts: (stage, npcId) => electron.ipcRenderer.invoke("viewer:npcTexts", stage, npcId),
  gameNameTexts: (stage, id, field) => electron.ipcRenderer.invoke("viewer:gameNameTexts", stage, id, field),
  npcPose: (actor, waitAnim, animation) => electron.ipcRenderer.invoke("viewer:npcPose", actor, waitAnim, animation),
  materialDecor: (material) => electron.ipcRenderer.invoke("viewer:materialDecor", material),
  pieceFileSize: (piece, cellSize) => electron.ipcRenderer.invoke("viewer:pieceFileSize", piece, cellSize),
  decorUnder: (stage, scenario, area) => electron.ipcRenderer.invoke("viewer:decorUnder", stage, scenario, area),
  exportTexts: (text, name) => electron.ipcRenderer.invoke("viewer:exportTexts", text, name),
  importTexts: () => electron.ipcRenderer.invoke("viewer:importTexts"),
  carvedPieceMesh: (objectId) => electron.ipcRenderer.invoke("viewer:carvedPieceMesh", objectId),
  voxelMaterialLook: (material) => electron.ipcRenderer.invoke("viewer:voxelMaterialLook", material),
  voxelMaterialSheet: (material) => electron.ipcRenderer.invoke("viewer:voxelMaterialSheet", material),
  voxelPalettes: () => electron.ipcRenderer.invoke("viewer:voxelPalettes"),
  edibleMaterials: () => electron.ipcRenderer.invoke("viewer:edibleMaterials"),
  environmentMoods: () => electron.ipcRenderer.invoke("viewer:environmentMoods"),
  moodValues: (environment, profile) => electron.ipcRenderer.invoke("viewer:moodValues", environment, profile),
  scenePalettes: (stage, scenario) => electron.ipcRenderer.invoke("viewer:scenePalettes", stage, scenario),
  colorTexture: (texture) => electron.ipcRenderer.invoke("viewer:colorTexture", texture),
  voxelPackedTexture: (texture) => electron.ipcRenderer.invoke("viewer:voxelPackedTexture", texture),
  keptGameNpcs: () => electron.ipcRenderer.invoke("viewer:keptGameNpcs"),
  keepGameNpcs: (assets) => electron.ipcRenderer.invoke("viewer:keepGameNpcs", assets),
  gameNpc: (unit) => electron.ipcRenderer.invoke("viewer:gameNpc", unit),
  catalogue: () => electron.ipcRenderer.invoke("viewer:catalogue"),
  saveCatalogue: (catalogue) => electron.ipcRenderer.invoke("viewer:saveCatalogue", catalogue),
  builds: () => electron.ipcRenderer.invoke("viewer:builds"),
  saveBuilds: (builds) => electron.ipcRenderer.invoke("viewer:saveBuilds", builds),
  saveSession: (text, saveAs) => electron.ipcRenderer.invoke("viewer:saveSession", text, saveAs),
  autosaveSession: (text) => electron.ipcRenderer.invoke("viewer:autosaveSession", text),
  openSession: () => electron.ipcRenderer.invoke("viewer:openSession"),
  forgetSession: () => electron.ipcRenderer.invoke("viewer:forgetSession"),
  exportImport: () => electron.ipcRenderer.invoke("viewer:exportImport"),
  exportCurrent: () => electron.ipcRenderer.invoke("viewer:exportCurrent"),
  exportDetails: (details) => electron.ipcRenderer.invoke("viewer:exportDetails", details),
  exportFile: (name) => electron.ipcRenderer.invoke("viewer:exportFile", name),
  exportPreview: () => electron.ipcRenderer.invoke("viewer:exportPreview"),
  exportReadPicture: () => electron.ipcRenderer.invoke("viewer:exportReadPicture"),
  exportSetPreview: (bytes) => electron.ipcRenderer.invoke("viewer:exportSetPreview", bytes),
  exportRemovePreview: () => electron.ipcRenderer.invoke("viewer:exportRemovePreview"),
  exportBnzmap: (patchText: string | null, assets: ReadonlyMap<string, Uint8Array>) => electron.ipcRenderer.invoke("viewer:exportBnzmap", patchText, assets),
  exportChecks: (patchText: string | null, assets: ReadonlyMap<string, Uint8Array>) => electron.ipcRenderer.invoke("viewer:exportChecks", patchText, assets),
  exportTestInstall: (patchText: string | null, assets: ReadonlyMap<string, Uint8Array>) => electron.ipcRenderer.invoke("viewer:exportTestInstall", patchText, assets),
  exportTestInGame: (patchText: string | null, assets: ReadonlyMap<string, Uint8Array>) => electron.ipcRenderer.invoke("viewer:exportTestInGame", patchText, assets),
  inGameTestState: () => electron.ipcRenderer.invoke("viewer:inGameTestState"),
  inGameTestRestore: () => electron.ipcRenderer.invoke("viewer:inGameTestRestore"),
  onInGameTest: (listener: (state: never) => void) => {
    electron.ipcRenderer.on("viewer:inGameTest", (_event, state) => listener(state as never));
  },
  onTestInstallProgress: (listener: (progress: { fraction: number; mod: string }) => void) => {
    electron.ipcRenderer.on("viewer:testInstallProgress", (_event, progress) => listener(progress));
  },
  onAiCommand: (listener: (command: never) => void) => {
    electron.ipcRenderer.on("viewer:aiCommand", (_event, command) => listener(command as never));
  },
  aiAnswer: (answer: unknown) => electron.ipcRenderer.invoke("viewer:aiAnswer", answer),
};

electron.contextBridge.exposeInMainWorld("viewer", api);
