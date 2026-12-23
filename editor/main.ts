/**
 * The viewer's main process (Electron): it reads the game files on the user's computer and answers the window's
 * requests. The window itself has no access to files or to Node: it only gets the data it asks for (editor/preload.cts).
 *
 * Every request from the window is checked here: a map must be one of the game's maps, a patch must be a file that the
 * user chose in a dialog, a piece name must be a plain name.
 */

import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, protocol, shell } from "electron";
import { existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { execFile, spawn } from "node:child_process";
import { endInGameTest, inGameTestRunning } from "../patcher/inGameTest.ts";
import { copySaves } from "../patcher/saveCopies.ts";
import { readPatchFile } from "../core/bnzon/readPatchFile.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { withPatchDetails, type PatchDetails } from "../core/bnzon/patchHeader.ts";
import { AXES, TRANSFORM_FIELDS, withTransformEdits, type TransformEdit } from "../core/bnzon/transformEdits.ts";
import { checkPreview, readBnzmap, writeBnzmap } from "../core/bnzmap/bnzmapPackage.ts";
import {
  findGameInstallFolder,
  isInstallFolder,
  openGameInstallation,
} from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { aiLinkPath } from "./viewer/aiLinkPath.ts";
import { aiAppsView, changeAiAppLink, serverStart, userPlaces } from "./ai/aiAppLinks.ts";
import { isAiApp } from "./viewer/aiAppTypes.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { exportChecks, type ExportCheck } from "./viewer/exportChecks.ts";
import type { InGameTestState, TestInstallProgress, TestInstallResult } from "./viewer/exportCheckTypes.ts";
import { findWaitLists, nsoDataSegment } from "../core/game/npcWaitLists.ts";
import type { OpenSceneRequest, PatchSummary, SessionFile, ViewerStatus } from "./viewer/sceneData.ts";
import { OLD_SESSION_EXTENSION, readSession, SESSION_EXTENSION, sessionText, type EditorSession } from "./viewer/editorSession.ts";
import { readTextsFile } from "./viewer/gameTexts.ts";
import { changeInterfaceSettings, maxSamplesOf, readAppSettings, type SettingsView } from "./viewer/appSettings.ts";
import { EDIT_MODES, type EditMode } from "./viewer/editModes.ts";
import { ViewerSession } from "./viewer/viewerSession.ts";
import { readDecorArea, readPreviewJobs } from "./viewer/terrainPreview.ts";
import { PIECE_CELL_SIZES } from "./viewer/modDocument.ts";
import { TEXTURE_NAME_PATTERN } from "./viewer/gameTextures.ts";
import { TEXTURE_LEVEL, TextureCache } from "./textureCache.ts";
import { clearMarkedViewCache, clearStorage, measureStorage } from "./storage.ts";
import { isClearablePart, type StorageView } from "./viewer/storageTypes.ts";
import { CATALOGUE_VERSION, EMPTY_CATALOGUE, readCatalogue, type AssetCatalogue, type CatalogueAsset } from "./viewer/assetCatalogue.ts";
import { BUILDS_FILE_NAME, BUILDS_VERSION, type Build } from "./viewer/myBuilds.ts";
import { readBuildsFile, writeBuildsFile } from "./buildsStore.ts";
import { GAME_NAME_KINDS } from "./viewer/gameNameKinds.ts";
import { GAME_NPCS_VERSION } from "./viewer/gameNpcList.ts";
import { moveOldAppFolder } from "./viewer/appFolder.ts";
import {
  exportFileBytes,
  exportPackageBytes,
  exportPackageOf,
  withExportPreview,
  exportSessionOf,
  exportView,
  importedPackage,
  withExportDetails,
  type ExportPackage,
  type ExportView,
} from "./viewer/exportPackage.ts";
import { PROJECT_PAGE } from "../core/about/about.ts";
import { readSuiteVersion } from "../core/about/suiteVersion.ts";
import { keepLocal, ownPageRequests, PAGE_SCHEME, pageAddress } from "../core/app/localOnly.ts";
import { EDITOR_FOLDER_NAME, localSettingsPath, PATCHER_FOLDER_NAME } from "../core/app/settingsPlace.ts";
import { systemProgram } from "../core/app/systemPrograms.ts";
import { readUserFile } from "../core/app/readUserFile.ts";
import { isRiskyPatch } from "../core/bnzon/riskyPatch.ts";

/** The project's root: this file runs from build/editor/main.js. */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = pageAddress("editor");
protocol.registerSchemesAsPrivileged([PAGE_SCHEME]);
/** Answers the page's requests, and only our own page's. */
const onRequest = ownPageRequests(ipcMain, PAGE);
/** A setting developers give by the environment for their checks; none in an installed app. */
const checksSetting = (name: string): string => (app.isPackaged ? "" : (process.env[name] ?? ""));
const PIECE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
/** The app's version, from the project's package.json (Electron's own would be its version when run from build/). */
const APP_VERSION = readSuiteVersion(projectRoot);

let session: ViewerSession | null = null;
/** The game's files (for the checks before export: editor/viewer/exportChecks.ts), and its version; null: none chosen. */
let gameFiles: RomfsReader | null = null;
let installedGameVersion: string | null = null;
/** What the command line asks to open first: "--stage=<map>", "--scenario=<n>" and a creation file. */
function readStart(): ViewerStatus["start"] {
  let stage: string | null = null;
  let scenario: number | null = null;
  let patchPath: string | null = null;
  for (const argument of process.argv.slice(app.isPackaged ? 1 : 2)) {
    if (argument.startsWith("--stage=")) {
      stage = argument.slice("--stage=".length);
    } else if (argument.startsWith("--scenario=")) {
      const number = Number.parseInt(argument.slice("--scenario=".length), 10);
      scenario = Number.isInteger(number) && number >= 1 ? number : null;
    } else if (/\.(bnzmap|bnzon)$/i.test(argument) && existsSync(argument)) {
      patchPath = resolve(argument);
    }
  }
  // Without a mod on the command line, nothing opens: the start screen lets the user choose.
  let patch: PatchSummary | null = null;
  if (patchPath !== null) {
    try {
      patch = summarizePatch(patchPath);
    } catch (error: unknown) {
      console.error(`The mod "${patchPath}" cannot be opened: ${errorText(error)}`);
    }
  }
  return { stage, scenario, patch };
}

/** Reads a mod file and says what it is; refuses a file that is not a valid mod. */
function summarizePatch(path: string): PatchSummary {
  const { patch } = readPatchFile(path);
  return {
    path,
    name: patch.name,
    map: patch.map,
    scenario: patch.scenario,
    author: patch.author,
    version: patch.version,
    description: patch.description,
    contact: patch.contact,
    website: patch.website,
    releaseNotes: patch.releaseNotes,
    layerCount: patch.layerCount,
    sublayerNames: patch.sublayerNames,
    risky: isRiskyPatch(patch),
  };
}

const start = readStart();
let status: ViewerStatus = { installFolder: null, problem: null, stages: [], start };
/** Patch files the user chose (in a dialog, or on the command line): the only ones the window may ask to open. */
const chosenPatches = new Set<string>(start.patch === null ? [] : [start.patch.path]);

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function useInstallFolder(folder: string | null): ViewerStatus {
  session = null;
  gameFiles = null;
  installedGameVersion = null;
  if (folder === null) {
    status = { installFolder: null, problem: null, stages: [], start };
    return status;
  }
  const installation = openGameInstallation(folder);
  if ("problem" in installation) {
    status = { installFolder: folder, problem: installation.problem, stages: [], start };
    return status;
  }
  try {
    const versions = readInstalledVersions(installation.installFolder);
    gameFiles = new RomfsReader(installation);
    installedGameVersion = versions.gameVersion;
    session = new ViewerSession(gameFiles, versions);
    session.setMaxSamples(maxSamplesOf(settingsView().settings.terrainDetail));
    textureCache = new TextureCache(app.getPath("userData"), versions.gameVersion);
    status = { installFolder: folder, problem: null, stages: session.listStages(), start };
    // A test in game the editor stopped during: its "mods" folder is put back once the game is closed.
    resumeInGameTest(installation.installFolder);
  } catch (error: unknown) {
    status = { installFolder: folder, problem: errorText(error), stages: [], start };
  }
  return status;
}

/** The user's own settings (core/app/settingsPlace.ts): the install folder, the last mod opened. */
function readSettings(): Record<string, unknown> {
  const settingsPath = localSettingsPath(projectRoot, process.env);
  if (!existsSync(settingsPath)) {
    return {};
  }
  const parsed: unknown = JSON.parse(readFileSync(settingsPath, "utf-8"));
  return typeof parsed === "object" && parsed !== null ? { ...parsed } : {};
}

function rememberSetting(key: string, value: unknown): void {
  const settings = readSettings();
  settings[key] = value;
  writeFileSync(localSettingsPath(projectRoot, process.env), `${JSON.stringify(settings, null, 2)}\n`, "utf-8");
}

/** The app's parameters, with the folders used when none is chosen. */
function settingsView(): SettingsView {
  let stored: Record<string, unknown> = {};
  try {
    stored = readSettings();
  } catch {
    stored = {};
  }
  const recompInstallFolder = status.installFolder;
  const versions = recompInstallFolder === null ? null : readInstalledVersions(recompInstallFolder);
  return {
    settings: readAppSettings(stored),
    recompInstallFolder,
    about: {
      appVersion: APP_VERSION,
      recompVersion: versions?.recompVersion ?? null,
      gameVersion: versions?.gameVersion ?? null,
    },
  };
}

/** The interface size applies to the whole page, like a zoom of the window. */
function applyInterfaceSize(window: BrowserWindow): void {
  window.webContents.setZoomFactor(settingsView().settings.interfaceSize / 100);
}

/** Decoded terrain textures, kept in the user's profile (see editor/textureCache.ts). */
let textureCache: TextureCache | null = null;

function requireSession(): ViewerSession {
  if (session === null) {
    throw new Error("No game installation is open.");
  }
  return session;
}

function checkSceneRequest(request: unknown): OpenSceneRequest {
  if (typeof request !== "object" || request === null) {
    throw new Error("The request is not an object.");
  }
  const { stage, scenario, patchPath, patchText } = request as Record<string, unknown>;
  if (typeof stage !== "string" || !status.stages.includes(stage)) {
    throw new Error("This map is not one of the game's maps.");
  }
  if (typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1) {
    throw new Error("The scenario must be a whole number from 1.");
  }
  if (patchPath !== null && (typeof patchPath !== "string" || !chosenPatches.has(patchPath))) {
    throw new Error("This patch file was not chosen in the dialog.");
  }
  if (patchText !== undefined && patchText !== null && (typeof patchText !== "string" || patchText.length > 20_000_000)) {
    throw new Error("The creation is not a patch text.");
  }
  return { stage, scenario, patchPath, patchText: typeof patchText === "string" ? patchText : null };
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1500,
    height: 950,
    title: "Kongrade Editor",
    // The app's icon (editor/icon/: the patcher's icon as a blueprint, drawn from app-icon.svg);
    // Windows takes the .ico.
    icon: join(projectRoot, "editor", "icon", process.platform === "win32" ? "app-icon.ico" : "app-icon.png"),
    backgroundColor: "#1d2026",
    webPreferences: {
      preload: join(projectRoot, "build", "editor", "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Its dictionaries would be downloaded: the app never goes online.
      spellcheck: false,
    },
  });
  window.removeMenu();
  // The window only shows our own page: no navigation, no new windows.
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  keepLocal(window.webContents.session, projectRoot, "editor");
  window.webContents.on("did-finish-load", () => applyInterfaceSize(window));
  void window.loadURL(PAGE);
  captureForChecks(window);
  startAiLink(window);
}

/**
 * The AI linked to the editor: its MCP server
 * (editor/ai/mcpServer.ts) sends each tool call on a local channel (editor/viewer/aiLinkPath.ts); the window runs it as
 * its own action (viewer.ts `runAiCommand`) and its answer goes back. One editor at a time listens: a second one leaves
 * the AI to the first.
 */
const aiWaiting = new Map<number, { socket: Socket; id: unknown }>();
let aiNextId = 1;

/** The longest message of the AI link (a file of texts to import is the largest: 20 MB). */
const AI_MESSAGE_MAX = 64 * 1024 * 1024;

function startAiLink(window: BrowserWindow): void {
  const path = aiLinkPath();
  if (process.platform !== "win32" && existsSync(path)) {
    try {
      unlinkSync(path);
    } catch {
      return;
    }
  }
  const server = createServer((socket) => {
    socket.setEncoding("utf-8");
    let buffer = "";
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (buffer.length > AI_MESSAGE_MAX) {
        socket.destroy();
        return;
      }
      for (let at = buffer.indexOf("\n"); at >= 0; at = buffer.indexOf("\n")) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        let message: { id?: unknown; tool?: unknown; input?: unknown };
        try {
          message = JSON.parse(line) as typeof message;
        } catch {
          continue;
        }
        if (typeof message.tool !== "string" || window.isDestroyed()) {
          socket.write(`${JSON.stringify({ id: message.id, ok: false, error: "The editor's window is not open." })}\n`);
          continue;
        }
        const id = aiNextId++;
        aiWaiting.set(id, { socket, id: message.id });
        const input = typeof message.input === "object" && message.input !== null ? message.input : {};
        window.webContents.send("viewer:aiCommand", { id, tool: message.tool, input });
      }
    });
    socket.on("error", () => socket.destroy());
  });
  server.on("error", (error) => console.error(`The AI link is not open: ${errorText(error)}`));
  server.listen(path);
  window.on("closed", () => server.close());
}

onRequest("viewer:aiAnswer", (_event, answer: unknown): void => {
  const record = typeof answer === "object" && answer !== null ? (answer as Record<string, unknown>) : {};
  const id = typeof record["id"] === "number" ? record["id"] : -1;
  const waiting = aiWaiting.get(id);
  if (waiting === undefined) {
    return;
  }
  aiWaiting.delete(id);
  const reply = record["ok"] === true ? { id: waiting.id, ok: true, result: record["result"] } : { id: waiting.id, ok: false, error: String(record["error"] ?? "Refused.") };
  if (!waiting.socket.destroyed) {
    waiting.socket.write(`${JSON.stringify(reply)}\n`);
  }
});

/**
 * For checks by developers: with BNZ_VIEWER_CAPTURE=<file.png> (and optionally BNZ_VIEWER_CAPTURE_SECONDS), the
 * viewer saves a picture of its window after that time, then closes.
 */
function captureForChecks(window: BrowserWindow): void {
  const target = checksSetting("BNZ_VIEWER_CAPTURE");
  if (target === "") {
    return;
  }
  const seconds = Number(process.env["BNZ_VIEWER_CAPTURE_SECONDS"] ?? "25");
  // BNZ_VIEWER_CAPTURE_MODE=<mode> (scene, source, area, action) chooses a mode; BNZ_VIEWER_CAPTURE_SELECT=<text> searches this
  // text in the list of the mode and clicks the first result. The info window is shown for the picture. The user's own
  // choices (mode, info window, labels, mod veil) are put back before the viewer closes.
  const mode = EDIT_MODES.indexOf((process.env["BNZ_VIEWER_CAPTURE_MODE"] ?? "") as EditMode);
  const search = process.env["BNZ_VIEWER_CAPTURE_SELECT"] ?? "";
  // BNZ_VIEWER_CAPTURE_CLICK=<id>,<id>…: clicks these buttons of the page last (for example "labels-toggle").
  const clicks = (process.env["BNZ_VIEWER_CAPTURE_CLICK"] ?? "").split(",").filter((id) => /^[a-z-]+$/.test(id));
  // BNZ_VIEWER_CAPTURE_WHEEL=<n>: turns the wheel n steps at the middle of the view (negative: zoom in), over the
  // labels layer when there is one, so that the wheel is checked there too; over the zoom test of the Parameters page
  // when it is shown.
  const wheelSteps = Number.parseInt(process.env["BNZ_VIEWER_CAPTURE_WHEEL"] ?? "0", 10) || 0;
  // BNZ_VIEWER_CAPTURE_ONLY_FIELDS=1: only the precomputed terrain (the voxel fields) stays drawn.
  // =pieces: the precomputed terrain and the pieces (no modifier terrain, no other mode).
  const onlyFields = process.env["BNZ_VIEWER_CAPTURE_ONLY_FIELDS"] ?? "";
  // BNZ_VIEWER_CAPTURE_STATS=<file.json>: also writes what drawing the view costs (draw calls, triangles, meshes, and
  // the time of one frame, measured over many) at the moment of the picture.
  const statsTarget = process.env["BNZ_VIEWER_CAPTURE_STATS"] ?? "";
  // BNZ_VIEWER_CAPTURE_CATALOGUE=1: captures the selected element into the catalogue (as its right-click menu's
  // Capture does) and opens the catalogue (use BNZ_VIEWER_CATALOGUE_FILE to keep the user's own catalogue apart).
  const captureCatalogue = process.env["BNZ_VIEWER_CAPTURE_CATALOGUE"] === "1";
  // BNZ_VIEWER_CAPTURE_CREATE=1: Create, the catalogue's newest asset placed once at the middle of the view.
  const createCheck = process.env["BNZ_VIEWER_CAPTURE_CREATE"] === "1";
  // BNZ_VIEWER_CAPTURE_MATERIAL=<seconds>: that long after the rest, opens the material window of the first material
  // row of the info window (a copied voxel piece selected), then BNZ_VIEWER_CAPTURE_WORLD=<palette> chooses that world.
  const materialSeconds = Number(process.env["BNZ_VIEWER_CAPTURE_MATERIAL"] ?? "-1");
  const materialWorld = process.env["BNZ_VIEWER_CAPTURE_WORLD"] ?? "";
  // BNZ_VIEWER_CAPTURE_PICK=<material>: chooses that material in the window (a double-click) and shows the Render.
  const materialPick = process.env["BNZ_VIEWER_CAPTURE_PICK"] ?? "";
  // BNZ_VIEWER_CAPTURE_APPLY=1: with PICK, the material is put on the piece with Apply; the window is then only hidden
  // (still open, so not chosen) to see the piece behind it.
  const materialApply = process.env["BNZ_VIEWER_CAPTURE_APPLY"] === "1";
  // BNZ_VIEWER_CAPTURE_ROW=<text>: after the rest, selects the row of Create's list with that text, shows its Properties.
  const rowText = process.env["BNZ_VIEWER_CAPTURE_ROW"] ?? "";
  // BNZ_VIEWER_CAPTURE_SESSION=<file>: Create, with that session opened (no dialog), before the mode is chosen.
  const sessionCheck = (process.env["BNZ_VIEWER_CAPTURE_SESSION"] ?? "") !== "";
  // BNZ_VIEWER_CAPTURE_LOAD=<seconds>: how long to wait for the session's map to load before choosing the mode.
  const loadSeconds = Number(process.env["BNZ_VIEWER_CAPTURE_LOAD"] ?? "0");
  // BNZ_VIEWER_CAPTURE_SETTLE=<seconds>: how long to wait after these actions before the picture (1.5 by default).
  const settleSeconds = Number(process.env["BNZ_VIEWER_CAPTURE_SETTLE"] ?? "1.5");
  const settleMilliseconds = (Number.isFinite(settleSeconds) && settleSeconds >= 0 ? settleSeconds : 1.5) * 1000;
  const prepare =
    `window.savedChoices = { ...localStorage };` +
    `if (document.getElementById("info").hidden) document.getElementById("info-toggle").click();` +
    `if (${mode} >= 0) document.querySelectorAll("#modes button")[${mode}]?.click();` +
    `if (${JSON.stringify(search)} !== "") {` +
    `  const box = document.getElementById("search"); box.value = ${JSON.stringify(search)};` +
    `  box.dispatchEvent(new Event("input")); document.querySelector("#results .link")?.click();` +
    `}` +
    `if (${captureCatalogue}) window.bnzCaptureSelected?.();` +
    `if (${createCheck}) window.bnzCreateCheck?.();` +
    `for (const id of ${JSON.stringify(clicks)}) document.getElementById(id)?.click();` +
    `if (${Number.isFinite(materialSeconds) && materialSeconds >= 0}) setTimeout(() => {` +
    `  const rows = [...document.querySelectorAll("#create-tab-list *")].filter((node) => node.children.length === 0 && /^VoxelFixMapParts|RaceLevelParts/.test(node.textContent ?? ""));` +
    `  rows[rows.length - 1]?.click(); document.getElementById("create-tab-properties-button")?.click();` +
    `  setTimeout(() => document.querySelector("#create-details .piece-material-choice")?.click(), 500);` +
    `  setTimeout(() => { const world = document.querySelector(".material-world select");` +
    `    if (world !== null && ${JSON.stringify(materialWorld)} !== "") { world.value = ${JSON.stringify(materialWorld)}; world.dispatchEvent(new Event("change")); }` +
    `    const cells = [...document.querySelectorAll(".material-cell")];` +
    `    const picked = ${JSON.stringify(materialPick)} === "" ? cells[3] : cells.find((cell) => cell.querySelector(".material-name")?.textContent === ${JSON.stringify(materialPick)});` +
    `    picked?.click();` +
    `    if (${JSON.stringify(materialPick)} !== "") setTimeout(() => {` +
    `      if (${materialApply}) { [...document.querySelectorAll(".material-dialog button")].find((button) => button.textContent === "Apply")?.click();` +
    `        setTimeout(() => { document.getElementById("material-dialog").hidden = true; }, 1500); }` +
    `      else picked?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));` +
    `      if (!document.getElementById("render-toggle").classList.contains("pressed")) document.getElementById("render-toggle").click(); }, 500); }, 2500);` +
    `}, ${Number.isFinite(materialSeconds) ? Math.max(0, materialSeconds) * 1000 : 0});` +
    `if (${JSON.stringify(rowText)} !== "") setTimeout(() => { const rows = [...document.querySelectorAll("#create-tab-list *")].filter((node) => node.children.length === 0 && node.textContent === ${JSON.stringify(rowText)});` +
    `  rows[0]?.click(); document.getElementById("create-tab-properties-button")?.click(); }, 3000);` +
    `if (${JSON.stringify(onlyFields)} !== "") window.bnzShowOnlyVoxelFields?.(${JSON.stringify(onlyFields)} === "pieces");` +
    `{ const view = document.getElementById("view"); const bounds = view.getBoundingClientRect();` +
    `  const zoomTest = document.querySelector(".zoom-test");` +
    `  const target = zoomTest ?? document.getElementById("floating-labels") ?? view.querySelector("canvas");` +
    `  const area = (zoomTest ?? view).getBoundingClientRect();` +
    `  for (let step = 0; step < Math.abs(${wheelSteps}); step++) target.dispatchEvent(new WheelEvent("wheel", {` +
    `    deltaY: ${wheelSteps} > 0 ? 100 : -100, clientX: area.left + area.width / 2, clientY: area.top + area.height / 2,` +
    `    bubbles: true, cancelable: true })); }`;
  const restore = `localStorage.clear(); for (const [key, value] of Object.entries(window.savedChoices ?? {})) localStorage.setItem(key, value);`;
  setTimeout(
    () => {
      void window.webContents
        .executeJavaScript(sessionCheck ? "window.bnzSessionCheck?.()" : "")
        .then(() => new Promise((done) => setTimeout(done, sessionCheck && Number.isFinite(loadSeconds) ? loadSeconds * 1000 : 0)))
        .then(() => window.webContents.executeJavaScript(prepare))
        .then(() => new Promise((done) => setTimeout(done, settleMilliseconds)))
        .then(() => window.webContents.capturePage())
        .then(async (image) => {
          writeFileSync(target, image.toPNG());
          if (statsTarget !== "") {
            const stats: unknown = await window.webContents.executeJavaScript(
              "({ render: window.bnzRenderStats?.() ?? null, createZones: window.bnzCreateZones?.() ?? null })",
            );
            writeFileSync(statsTarget, JSON.stringify(stats, null, 2));
          }
          return window.webContents.executeJavaScript(restore);
        })
        .finally(() => app.quit());
    },
    (Number.isFinite(seconds) ? seconds : 25) * 1000,
  );
}

onRequest("viewer:status", () => status);

// The worlds of the game, for "Open a game map" (read from the user's game).
onRequest("viewer:worlds", () => requireSession().listWorlds());

// The sinkholes of the scene last opened (each peg and the hole it opens).
onRequest("viewer:sinkholes", () => requireSession().sinkholes());

// The precomputed terrain of the scene last opened (its VoxelField list, core/voxel/voxelConst.ts).
// What captured elements need besides their links, in the scene last opened (only well-formed owners are read).
onRequest("viewer:captureResources", (_event, owners: unknown) => {
  const text = (value: unknown): value is string => typeof value === "string" && value.length <= 256;
  if (!Array.isArray(owners) || owners.length > 10_000) {
    throw new Error("These are not elements to capture.");
  }
  const checked = owners.map((owner: unknown) => {
    const entry = (typeof owner === "object" && owner !== null ? owner : {}) as Record<string, unknown>;
    if (!text(entry["id"]) || !text(entry["unitName"]) || !(entry["modelName"] === null || text(entry["modelName"])) || !(entry["pieceGeometry"] === null || text(entry["pieceGeometry"]))) {
      throw new Error("These are not elements to capture.");
    }
    return { id: entry["id"], unitName: entry["unitName"], modelName: entry["modelName"], pieceGeometry: entry["pieceGeometry"] };
  });
  return requireSession().captureResources(checked);
});

// The sublayers of a scenario of a game map, without opening it (for the Sublayer list before Load).
onRequest("viewer:sublayers", (_event, stage: unknown, scenario: unknown) => {
  const current = requireSession();
  if (typeof stage !== "string" || !status.stages.includes(stage) || typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1) {
    throw new Error("This is not a map and scenario of the game.");
  }
  return current.sublayersOfScenario(stage, scenario);
});

onRequest("viewer:voxelFields", (_event, heights: unknown) => {
  // Only the fields that reach into these heights (a sublayer), or all of them.
  const range =
    typeof heights === "object" && heights !== null && "bottom" in heights && "top" in heights &&
    typeof heights.bottom === "number" && typeof heights.top === "number" && Number.isFinite(heights.bottom) && Number.isFinite(heights.top)
      ? { bottom: heights.bottom, top: heights.top }
      : null;
  return requireSession().voxelFields(range);
});

// The terrain that the area shapes of the scene last opened make (computed once per scene).
onRequest("viewer:modifierTerrain", () => requireSession().modifierTerrain());

onRequest("viewer:settings", () => settingsView());

// The window may change only its interface choices, only to listed values (editor/viewer/appSettings.ts); never a folder.
onRequest("viewer:changeSettings", (event, change: unknown) => {
  const changed = changeInterfaceSettings(settingsView().settings, change);
  for (const [key, value] of Object.entries(changed)) {
    if (key !== "saveFolder") {
      rememberSetting(key, value);
    }
  }
  const window = BrowserWindow.fromWebContents(event.sender);
  if (window !== null) {
    applyInterfaceSize(window);
  }
  // The terrain detail: the next meshes are made at it (the window opens its map again).
  session?.setMaxSamples(maxSamplesOf(changed.terrainDetail));
  return settingsView();
});

// The Parameters' "Storage": the space taken, and the two caches the user can clear (editor/storage.ts).
function storageView(): Promise<StorageView> {
  const editorFolder = app.getPath("userData");
  // An AppImage is one file, opened elsewhere while it runs; from the sources, the built code and Electron.
  const appImage = process.env["APPIMAGE"];
  const programs = appImage !== undefined && appImage !== "" ? [appImage] : app.isPackaged ? [dirname(process.execPath)] : [dirname(process.execPath), join(projectRoot, "build")];
  return measureStorage({ editorFolder, patcherFolder: join(dirname(editorFolder), PATCHER_FOLDER_NAME), settingsFile: localSettingsPath(projectRoot, process.env), programs });
}
onRequest("viewer:storage", () => storageView());
onRequest("viewer:clearStorage", async (_event, part: unknown) => {
  if (!isClearablePart(part)) {
    throw new Error("Not a cache that can be cleared.");
  }
  await clearStorage(app.getPath("userData"), part);
  return storageView();
});

// The Parameters' "AI assistant": the AI apps linked to the editor's MCP server in one click (editor/ai/aiAppLinks.ts).
// Only the apps of AI_APPS; the window never names a file or a command.
function aiApps(): ReturnType<typeof aiAppsView> {
  return aiAppsView(userPlaces(process.env, app.getPath("home")), serverStart(process.execPath, projectRoot));
}
onRequest("viewer:aiApps", () => aiApps());
onRequest("viewer:linkAiApp", async (_event, which: unknown, link: unknown) => {
  if (!isAiApp(which) || typeof link !== "boolean") {
    throw new Error("Not an AI app the editor links to.");
  }
  await changeAiAppLink(which, userPlaces(process.env, app.getPath("home")), link ? serverStart(process.execPath, projectRoot) : null, process.env);
  return aiApps();
});
onRequest("viewer:copyAiSettings", () => {
  clipboard.writeText(aiApps().settings);
});

// The project's page, in the user's browser: the address is ours, whatever the window asks.
onRequest("viewer:openProjectPage", () => shell.openExternal(PROJECT_PAGE));

onRequest("viewer:chooseInstallFolder", async () => {
  const answer = await dialog.showOpenDialog({ properties: ["openDirectory"], title: "Recomp install folder" });
  const folder = answer.filePaths[0];
  if (answer.canceled || folder === undefined) {
    return status;
  }
  if (!isInstallFolder(folder)) {
    status = { ...status, problem: `"${folder}" is not a recomp install folder (it has no romfs/index.json).` };
    return status;
  }
  rememberSetting("recompInstallFolder", folder);
  return useInstallFolder(folder);
});

onRequest("viewer:choosePatch", async () => {
  const answer = await dialog.showOpenDialog({
    properties: ["openFile"],
    title: "Open a mod",
    filters: [{ name: "Mods", extensions: ["bnzmap", "bnzon"] }],
  });
  const path = answer.filePaths[0];
  if (answer.canceled || path === undefined) {
    return null;
  }
  const summary = summarizePatch(path);
  chosenPatches.add(path);
  return summary;
});

onRequest("viewer:openScene", (_event, request: unknown) => {
  const { stage, scenario, patchPath, patchText } = checkSceneRequest(request);
  // A creation of the Create environment comes as text: the patcher's parser checks it.
  const creation =
    typeof patchText === "string" ? { patch: parseBnzon(patchText), assets: new Map<string, Uint8Array>() } : patchPath === null ? null : readPatchFile(patchPath);
  return requireSession().openScene(stage, scenario, creation);
});

/** The moves the window sends (move, turn, stretch), checked (types and ranges: the patch is checked once rewritten). */
function checkMoves(moves: unknown): TransformEdit[] {
  if (!Array.isArray(moves) || moves.length > 100_000) {
    throw new Error("The moves are not a list.");
  }
  const word = (value: unknown, pattern: RegExp): string => {
    if (typeof value !== "string" || !pattern.test(value)) {
      throw new Error("A move names no valid map, list or element.");
    }
    return value;
  };
  const number = (value: unknown): number => {
    if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e7) {
      throw new Error("A move has a value that is not a number.");
    }
    return value;
  };
  return moves.map((move: unknown): TransformEdit => {
    if (typeof move !== "object" || move === null) {
      throw new Error("A move is not an object.");
    }
    const entry = move as Record<string, unknown>;
    const field = TRANSFORM_FIELDS.find((name) => name === entry["field"]);
    const axis = AXES.find((name) => name === entry["axis"]);
    const scenario = entry["scenario"];
    if (field === undefined || axis === undefined || typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1 || scenario > 999) {
      throw new Error("A move has no valid field, axis or scenario.");
    }
    return {
      map: word(entry["map"], /^[A-Za-z0-9_]{1,64}$/),
      scenario,
      list: word(entry["list"], /^[A-Za-z]{1,32}$/),
      objectId: word(entry["objectId"], /^[0-9A-Za-z-]{1,64}$/),
      field,
      axis,
      expected: number(entry["expected"]),
      value: number(entry["value"]),
    };
  });
}

/** The details the window sends, checked (types only: the patch itself is checked once rewritten). */
function checkDetails(details: unknown): PatchDetails {
  if (typeof details !== "object" || details === null) {
    throw new Error("The details are not an object.");
  }
  const { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes } = details as Record<string, unknown>;
  const optional = (value: unknown): string | null => (typeof value === "string" ? value : null);
  if (typeof name !== "string" || name.trim() === "" || typeof author !== "string" || author.trim() === "") {
    throw new Error("A mod needs a name and an author.");
  }
  if (typeof layerCount !== "number" || !Number.isInteger(layerCount) || layerCount < 1) {
    throw new Error("The number of layers must be a whole number, 1 or more.");
  }
  if (!Array.isArray(sublayerNames) || !sublayerNames.every((each) => typeof each === "string")) {
    throw new Error("The layers' names must be texts.");
  }
  return {
    name,
    layerCount,
    sublayerNames: sublayerNames as string[],
    author,
    version: optional(version),
    description: optional(description),
    contact: optional(contact),
    website: optional(website),
    releaseNotes: optional(releaseNotes),
  };
}

// Writes a mod's details (name, layers, author, version, description, contact, website) into its own file, a .bnzon or a .bnzmap,
// only for a file the user opened. Only the header changes; the file is written whole, then put in place.
// Save: the mod's details and the moves of its elements, written into the mod's own file.
onRequest("viewer:saveMod", (_event, path: unknown, details: unknown, moves: unknown) => {
  if (typeof path !== "string" || !chosenPatches.has(path)) {
    throw new Error("This mod was not opened by the user.");
  }
  const checked = checkDetails(details);
  const checkedMoves = checkMoves(moves);
  const rewrite = (text: string): string => withTransformEdits(withPatchDetails(text, checked), checkedMoves);
  let bytes: Uint8Array;
  if (path.toLowerCase().endsWith(".bnzmap")) {
    const creation = readBnzmap(readUserFile(path));
    bytes = writeBnzmap(rewrite(creation.patchText), creation.assets, creation.preview);
  } else {
    bytes = new TextEncoder().encode(rewrite(readUserFile(path).toString("utf-8")));
  }
  const temporary = `${path}.saving`;
  writeFileSync(temporary, bytes);
  renameSync(temporary, path);
  return summarizePatch(path);
});

onRequest("viewer:pieceMesh", (_event, geometry: unknown) => {
  if (typeof geometry !== "string" || !PIECE_NAME_PATTERN.test(geometry)) {
    throw new Error("This is not a piece name.");
  }
  return requireSession().pieceMesh(geometry);
});

// Create's terrain preview: the jobs are checked (editor/viewer/terrainPreview.ts) before anything is painted.
// While it paints, it tells the window how far it is ("viewer:bakeProgress", 0 to 1), for the status bar.
onRequest("viewer:terrainPreview", (event, jobs: unknown) =>
  requireSession().terrainPreview(readPreviewJobs(jobs), (share) => event.sender.send("viewer:bakeProgress", share)),
);

// A game model: asked by its name (letters, digits and "_" only, so it stays one file of "Model/").
onRequest("viewer:objectModel", (_event, name: unknown, level: unknown) => {
  if (typeof name !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(name)) {
    throw new Error("This is not a model name.");
  }
  if (typeof level !== "number" || !Number.isInteger(level) || level < 0 || level > 8) {
    throw new Error("This is not a level of detail.");
  }
  return requireSession().objectModel(name, level);
});

// One of the game's voxel people, whole (editor/viewer/voxelNpcModel.ts): asked by its actor and the map it is in.
onRequest("viewer:voxelNpcModel", (_event, actor: unknown, stage: unknown) => {
  if (typeof actor !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(actor)) {
    throw new Error("This is not a character's name.");
  }
  if (typeof stage !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(stage)) {
    throw new Error("This is not a map name.");
  }
  return requireSession().voxelNpcModel(actor, stage);
});

// How captured elements look (Create draws its copies): a map's name, a scenario, and at most 500 elements, each with
// texts for its list, class and actor and an object for its fields.
onRequest("viewer:assetShapes", (_event, stage: unknown, scenario: unknown, elements: unknown) => {
  if (typeof stage !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(stage)) {
    throw new Error("This is not a map name.");
  }
  if (typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 0 || scenario > 99) {
    throw new Error("This is not a scenario.");
  }
  if (!Array.isArray(elements) || elements.length > 500) {
    throw new Error("These are not elements.");
  }
  const requests = elements.map((element: unknown) => {
    const record = typeof element === "object" && element !== null ? (element as Record<string, unknown>) : {};
    const { list, className, unitName, fields } = record;
    if (
      typeof list !== "string" ||
      typeof className !== "string" ||
      typeof unitName !== "string" ||
      typeof fields !== "object" ||
      fields === null ||
      Array.isArray(fields)
    ) {
      throw new Error("This is not an element.");
    }
    return { list, className, unitName, fields: fields as Record<string, unknown> };
  });
  return requireSession().assetShapes(stage, scenario, requests);
});

// A piece dug by erasers: asked by its Id, which must be one of the scene's (the session checks it).
onRequest("viewer:carvedPieceMesh", (_event, objectId: unknown) => {
  if (typeof objectId !== "string" || !/^[0-9A-Za-z-]{1,64}$/.test(objectId)) {
    throw new Error("This is not an element Id.");
  }
  return requireSession().carvedPieceMesh(objectId);
});

onRequest("viewer:voxelMaterialLook", (_event, material: unknown) => {
  if (typeof material !== "string" || !PIECE_NAME_PATTERN.test(material) || material.length > 64) {
    throw new Error("This is not a material name.");
  }
  return requireSession().voxelMaterialLook(material);
});

onRequest("viewer:voxelMaterialSheet", (_event, material: unknown) => {
  if (typeof material !== "string" || !PIECE_NAME_PATTERN.test(material) || material.length > 64) {
    throw new Error("This is not a material name.");
  }
  return requireSession().voxelMaterialSheet(material);
});

onRequest("viewer:voxelPalettes", () => requireSession().voxelPalettes());

onRequest("viewer:edibleMaterials", () => requireSession().edibleMaterials());

onRequest("viewer:environmentMoods", () => requireSession().environmentMoods());

onRequest("viewer:moodValues", (_event, environment: unknown, profile: unknown) => {
  if (typeof environment !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(environment) || typeof profile !== "string" || !/^[A-Za-z0-9_]{1,64}$/.test(profile)) {
    throw new Error("This is not a level's environment and profile.");
  }
  return requireSession().moodValues(environment, profile);
});

onRequest("viewer:scenePalettes", (_event, stage: unknown, scenario: unknown) => {
  if (typeof stage !== "string" || !PIECE_NAME_PATTERN.test(stage) || !Number.isInteger(scenario) || (scenario as number) < 1) {
    throw new Error("This is not a map and scenario.");
  }
  return requireSession().scenePalettes(stage, scenario as number);
});

// A packed texture of the terrain (BC7, kept compressed, same size as the colour textures); null when it cannot be read.
onRequest("viewer:voxelPackedTexture", (_event, texture: unknown) => {
  if (typeof texture !== "string" || !TEXTURE_NAME_PATTERN.test(texture)) {
    throw new Error("This is not a texture name.");
  }
  try {
    return requireSession().voxelPackedTexture(texture, TEXTURE_LEVEL);
  } catch {
    return null;
  }
});

// A terrain texture, decoded from the user's game (or read back from their cache); null when it cannot be read.
onRequest("viewer:colorTexture", (_event, texture: unknown) => {
  if (typeof texture !== "string" || !TEXTURE_NAME_PATTERN.test(texture)) {
    throw new Error("This is not a texture name.");
  }
  const current = requireSession();
  try {
    return (textureCache ?? new TextureCache(app.getPath("userData"), null)).get(texture, () => current.colorTexture(texture, TEXTURE_LEVEL));
  } catch {
    return null;
  }
});

// The asset catalogue (editor/viewer/assetCatalogue.ts): in the user's own folder (app data), never in the project, since
// its pictures are drawn from the game's models.
const CATALOGUE_FILE_NAME = "asset-catalogue.json";
function cataloguePath(): string {
  // For checks by developers: BNZ_VIEWER_CATALOGUE_FILE=<file.json> keeps the catalogue there instead.
  const forChecks = checksSetting("BNZ_VIEWER_CATALOGUE_FILE");
  return forChecks !== "" ? resolve(forChecks) : join(app.getPath("userData"), CATALOGUE_FILE_NAME);
}

onRequest("viewer:catalogue", (): AssetCatalogue => {
  const path = cataloguePath();
  if (!existsSync(path)) {
    return EMPTY_CATALOGUE;
  }
  try {
    return readCatalogue(JSON.parse(readFileSync(path, "utf-8")));
  } catch {
    return EMPTY_CATALOGUE;
  }
});

// Only a catalogue of the expected shape is written (its wrong assets left out); written whole, then put in place.
onRequest("viewer:saveCatalogue", (_event, catalogue: unknown): AssetCatalogue => {
  const checked = readCatalogue(catalogue);
  const path = cataloguePath();
  const temporary = `${path}.saving`;
  writeFileSync(temporary, JSON.stringify(checked), "utf-8");
  renameSync(temporary, path);
  return checked;
});

// The user's own builds (the catalogue's "My builds", editor/viewer/myBuilds.ts): in a file of their own beside it.
function buildsPath(): string {
  return join(dirname(cataloguePath()), BUILDS_FILE_NAME);
}

onRequest("viewer:builds", (): readonly Build[] => readBuildsFile(buildsPath()));
onRequest("viewer:saveBuilds", (_event, builds: unknown): readonly Build[] => writeBuildsFile(buildsPath(), { version: BUILDS_VERSION, builds }));

// The characters of the catalogue's "NPCs" category (editor/viewer/gameNpcList.ts): read from the user's game one by one
// and drawn once, then kept in the user's own folder, for this version of the game and of the category.
const GAME_NPCS_FILE_NAME = "game-npcs.json";
function gameNpcsPath(): string {
  return join(dirname(cataloguePath()), GAME_NPCS_FILE_NAME);
}

onRequest("viewer:keptGameNpcs", (): CatalogueAsset[] => {
  try {
    const kept = JSON.parse(readFileSync(gameNpcsPath(), "utf-8")) as { version?: unknown; gameVersion?: unknown; catalogue?: unknown };
    return kept.version === GAME_NPCS_VERSION && kept.gameVersion === installedGameVersion ? [...readCatalogue(kept.catalogue).assets] : [];
  } catch {
    return [];
  }
});

onRequest("viewer:keepGameNpcs", (_event, assets: unknown): void => {
  const catalogue = readCatalogue({ version: CATALOGUE_VERSION, categories: [], assets });
  const path = gameNpcsPath();
  const temporary = `${path}.saving`;
  writeFileSync(temporary, JSON.stringify({ version: GAME_NPCS_VERSION, gameVersion: installedGameVersion, catalogue }), "utf-8");
  renameSync(temporary, path);
});

onRequest("viewer:gameNpc", (_event, unit: unknown) => {
  if (typeof unit !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(unit)) {
    throw new Error("This is not a character's name.");
  }
  return requireSession().gameNpc(unit);
});

// ---------- an NPC's lines, a banana's name, and the files of texts (editor/viewer/gameTexts.ts) ----------

onRequest("viewer:npcTexts", (_event, stage: unknown, npcId: unknown) => {
  if (typeof stage !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(stage)) {
    throw new Error("This is not a map name.");
  }
  if (typeof npcId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(npcId)) {
    throw new Error("This is not an element's Id.");
  }
  return requireSession().npcTexts(stage, npcId);
});

onRequest("viewer:gameNameTexts", (_event, stage: unknown, id: unknown, field: unknown) => {
  if (typeof stage !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(stage)) {
    throw new Error("This is not a map name.");
  }
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    throw new Error("This is not an element's Id.");
  }
  const kind = GAME_NAME_KINDS.find((candidate) => candidate.field === field);
  if (kind === undefined) {
    throw new Error("This is not a kind of names.");
  }
  return requireSession().gameNameTexts(stage, id, kind);
});

/**
 * The game's lists of NPC waits, read once from its program ("exefs/main" of the install folder, on the player's
 * computer; core/game/npcWaitLists.ts); null when it cannot be read.
 */
let waitLists: { readonly folder: string; readonly lists: readonly (readonly string[])[] | null } | null = null;
function gameWaitLists(): readonly (readonly string[])[] | null {
  const folder = status.installFolder;
  if (folder === null) {
    return null;
  }
  if (waitLists?.folder !== folder) {
    let lists: string[][] | null = null;
    try {
      lists = findWaitLists(nsoDataSegment(readFileSync(join(folder, "exefs", "main"))));
    } catch {
      lists = null;
    }
    waitLists = { folder, lists };
  }
  return waitLists.lists;
}

// An NPC's posed skeleton: its actor (letters, digits and "_"), its row's "WaitAnim" (a whole number or null) and the
// animation asked (a name, or null for the wait the row gives).
onRequest("viewer:npcPose", (_event, actor: unknown, waitAnim: unknown, animation: unknown) => {
  if (typeof actor !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(actor)) {
    throw new Error("This is not an actor's name.");
  }
  if (waitAnim !== null && (typeof waitAnim !== "number" || !Number.isInteger(waitAnim) || waitAnim < -1 || waitAnim > 1000)) {
    throw new Error("This is not a WaitAnim value.");
  }
  if (animation !== null && (typeof animation !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(animation))) {
    throw new Error("This is not an animation's name.");
  }
  const lists = gameWaitLists();
  return requireSession().npcPose(actor, waitAnim, animation, lists === null ? null : () => lists);
});

// What a game piece's voxel file weighs on cells of one of the game's sizes: a piece's name and a cell size.
onRequest("viewer:pieceFileSize", (_event, piece: unknown, cellSize: unknown) => {
  if (typeof piece !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(piece)) {
    throw new Error("This is not a piece's name.");
  }
  if (!(PIECE_CELL_SIZES as readonly unknown[]).includes(cellSize)) {
    throw new Error("This is not a cell size of the game.");
  }
  return requireSession().pieceFileSize(piece, cellSize as number);
});

// The decor the game puts on one of its materials: a material's name (letters, digits and "_").
onRequest("viewer:materialDecor", (_event, material: unknown) => {
  if (typeof material !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(material)) {
    throw new Error("This is not a material's name.");
  }
  return requireSession().materialDecor(material);
});

// The decor a level placed ahead inside an area: a level's name, a scenario, and an area the painter knows.
onRequest("viewer:decorUnder", (_event, stage: unknown, scenario: unknown, area: unknown) => {
  if (typeof stage !== "string" || !/^[0-9A-Za-z_]{1,96}$/.test(stage)) {
    throw new Error("This is not a level's name.");
  }
  if (typeof scenario !== "number" || !Number.isInteger(scenario) || scenario < 1 || scenario > 99) {
    throw new Error("This is not a scenario.");
  }
  return requireSession().decorUnder(stage, scenario, readDecorArea(area));
});

const TEXTS_FILTERS = [{ name: "Texts (text)", extensions: ["txt"] }];
/** The largest file of texts read (a mod's texts in 17 languages stay far below). */
const TEXTS_FILE_MAX = 20 * 1024 * 1024;

// Only a file of texts is written (checked here): a local file the user chooses; nothing is sent anywhere.
onRequest("viewer:exportTexts", async (_event, text: unknown, name: unknown): Promise<boolean> => {
  if (typeof text !== "string" || text.length > TEXTS_FILE_MAX) {
    throw new Error("The texts must come as text.");
  }
  readTextsFile(text);
  const fileName = typeof name === "string" && /^[\w .-]{1,80}$/.test(name) ? name : "texts";
  const answer = await dialog.showSaveDialog({ title: "Export the texts", defaultPath: `${fileName}.txt`, filters: TEXTS_FILTERS });
  if (answer.canceled || answer.filePath === undefined || answer.filePath === "") {
    return false;
  }
  writeFileSync(answer.filePath, text, "utf-8");
  return true;
});

onRequest("viewer:importTexts", async (): Promise<string | null> => {
  const answer = await dialog.showOpenDialog({ properties: ["openFile"], title: "Import texts", filters: TEXTS_FILTERS });
  const path = answer.filePaths[0];
  if (answer.canceled || path === undefined) {
    return null;
  }
  if (statSync(path).size > TEXTS_FILE_MAX) {
    throw new Error("This file is too large for a file of texts.");
  }
  return readFileSync(path, "utf-8");
});

// ---------- the editor's session files (editor/viewer/editorSession.ts) ----------

/** The session file opened or saved last: Save writes there again without asking (the window never names a path). */
let sessionPath: string | null = null;
const SESSION_FILTERS = [{ name: "Kongrade Editor sessions", extensions: [SESSION_EXTENSION] }];
/** Opening also takes the sessions saved before "BNZ" named the game. */
const OPEN_SESSION_FILTERS = [{ name: "Kongrade Editor sessions", extensions: [SESSION_EXTENSION, OLD_SESSION_EXTENSION] }];

// Only a session this version reads is written (checked again here); the file is asked for the first time, or always with `saveAs`.
/** The session the window sends (View's and Create's parts), with Export's package added: its bytes never go through the window. */
function sessionToWrite(text: unknown): { windowParts: EditorSession; session: EditorSession } {
  if (typeof text !== "string") {
    throw new Error("The session must come as text.");
  }
  const { export: _fromWindow, modPreview: _previewFromWindow, ...windowParts } = readSession(text);
  const withPreview = modPreview === null ? windowParts : { ...windowParts, modPreview: Buffer.from(modPreview).toString("base64") };
  return { windowParts, session: exported === null ? withPreview : { ...withPreview, export: exportSessionOf(exported.package, exported.name) } };
}

/** Writes the session whole, then puts it in place. */
function writeSession(path: string, session: EditorSession): void {
  const temporary = `${path}.saving`;
  writeFileSync(temporary, sessionText(session), "utf-8");
  renameSync(temporary, path);
}

onRequest("viewer:saveSession", async (_event, text: unknown, saveAs: unknown): Promise<SessionFile | null> => {
  const { windowParts, session } = sessionToWrite(text);
  let path = sessionPath;
  if (path === null || saveAs === true) {
    const answer = await dialog.showSaveDialog({ title: "Save the session", defaultPath: path ?? `session.${SESSION_EXTENSION}`, filters: SESSION_FILTERS });
    if (answer.canceled || answer.filePath === undefined || answer.filePath === "") {
      return null;
    }
    path = answer.filePath;
  }
  writeSession(path, session);
  sessionPath = path;
  return { name: basename(path), session: windowParts };
});

// The autosave (Parameters): into the session's own file, never asking; nothing while the session has no file yet.
onRequest("viewer:autosaveSession", (_event, text: unknown): SessionFile | null => {
  const path = sessionPath;
  if (path === null) {
    return null;
  }
  const { windowParts, session } = sessionToWrite(text);
  writeSession(path, session);
  return { name: basename(path), session: windowParts };
});

onRequest("viewer:openSession", async (): Promise<SessionFile | null> => {
  // For checks by developers: BNZ_VIEWER_CAPTURE_SESSION=<file> opens that session without asking.
  const given = checksSetting("BNZ_VIEWER_CAPTURE_SESSION");
  const answer =
    given !== ""
      ? { canceled: false, filePaths: [given] }
      : await dialog.showOpenDialog({ properties: ["openFile"], title: "Open a session", filters: OPEN_SESSION_FILTERS });
  const path = answer.filePaths[0];
  if (answer.canceled || path === undefined) {
    return null;
  }
  const { export: kept, modPreview: keptPreview, ...session } = readSession(readUserFile(path).toString("utf-8"));
  modPreview = keptPreview === undefined ? null : new Uint8Array(Buffer.from(keptPreview, "base64"));
  // The session is open in every environment: Export takes its package (checked), or has none.
  exported = kept === undefined ? null : { package: exportPackageOf(kept), name: kept.name, folder: null };
  sessionPath = path;
  return { name: basename(path), session };
});

// ---------- Export: one .bnzmap package prepared (editor/viewer/exportPackage.ts) ----------

/**
 * The package prepared in Export: imported from a .bnzmap the user chose (its name; its folder, where an export is
 * offered first), or taken from the session opened (no folder then). Kept in the session (`viewer:saveSession`).
 */
let exported: { package: ExportPackage; name: string; folder: string | null } | null = null;
/** The picture of the session's own mod (its .bnzmap's "preview.png"), kept in the session; null: none. */
let modPreview: Uint8Array | null = null;

/** The size the game shows a save's picture at (BtnMenuSave_L.bflyt, pane P_Image_00): the preview's size. */
const PREVIEW_WIDTH = 275;
const PREVIEW_HEIGHT = 154;


function requireExport(): { package: ExportPackage; name: string; folder: string | null } {
  if (exported === null) {
    throw new Error("No .bnzmap is imported in Export.");
  }
  return exported;
}

onRequest("viewer:exportImport", async (): Promise<ExportView | null> => {
  const answer = await dialog.showOpenDialog({ properties: ["openFile"], title: "Import a .bnzmap", filters: [{ name: "Mods", extensions: ["bnzmap"] }] });
  const path = answer.filePaths[0];
  if (answer.canceled || path === undefined) {
    return null;
  }
  exported = { package: importedPackage(readUserFile(path)), name: basename(path), folder: dirname(path) };
  return exportView(exported.package, exported.name);
});

onRequest("viewer:exportCurrent", (): ExportView | null => (exported === null ? null : exportView(exported.package, exported.name)));

onRequest("viewer:exportDetails", (_event, details: unknown): ExportView => {
  const open = requireExport();
  open.package = withExportDetails(open.package, checkDetails(details));
  return exportView(open.package, open.name);
});

onRequest("viewer:exportFile", (_event, name: unknown): Uint8Array | null => {
  if (typeof name !== "string" || name.length > 512) {
    throw new Error("This is not a file name of the package.");
  }
  return exportFileBytes(requireExport().package, name);
});

// The preview of what Export shows: the .bnzmap imported's, or else the session's mod's.
onRequest("viewer:exportPreview", (): Uint8Array | null => (exported !== null ? (exported.package.preview ?? null) : modPreview));

// A picture chosen on disk for the preview, as a PNG with its size: the window lets the user cut the 275 Ã— 154 shape
// out of it where they want (editor/renderer/previewCrop.ts), then sends it back (`viewer:exportSetPreview`).
onRequest("viewer:exportReadPicture", async (event): Promise<{ png: Uint8Array; width: number; height: number } | null> => {
  const owner = BrowserWindow.fromWebContents(event.sender);
  const options = { properties: ["openFile" as const], title: "Choose the preview", filters: [{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "bmp"] }] };
  const answer = owner === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(owner, options);
  const path = answer.filePaths[0];
  if (answer.canceled || path === undefined) {
    return null;
  }
  const image = nativeImage.createFromPath(path);
  if (image.isEmpty()) {
    throw new Error(`"${basename(path)}" is not a picture the editor can read (PNG, JPEG, BMP).`);
  }
  return { png: new Uint8Array(image.toPNG()), ...image.getSize() };
});

// The preview made by the window: a PNG of 275 Ã— 154 (checked), for what Export shows.
onRequest("viewer:exportSetPreview", (_event, bytes: unknown): void => {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error("The preview must come as a PNG's bytes.");
  }
  checkPreview(bytes);
  const { width, height } = nativeImage.createFromBuffer(Buffer.from(bytes)).getSize();
  if (width !== PREVIEW_WIDTH || height !== PREVIEW_HEIGHT) {
    throw new Error(`The preview must be ${PREVIEW_WIDTH} Ã— ${PREVIEW_HEIGHT} (it is ${width} Ã— ${height}).`);
  }
  if (exported !== null) {
    exported.package = withExportPreview(exported.package, bytes);
  } else {
    modPreview = bytes;
  }
});

onRequest("viewer:exportRemovePreview", (): void => {
  if (exported !== null) {
    exported.package = withExportPreview(exported.package, null);
  } else {
    modPreview = null;
  }
});

/** The session's mod's own files sent by the window (its imported models' STL files), checked as a package's. */
function checkModAssets(assets: unknown): Map<string, Uint8Array> {
  if (!(assets instanceof Map)) {
    throw new Error("The mod's files must be a map of paths and bytes.");
  }
  const checked = new Map<string, Uint8Array>();
  for (const [path, bytes] of assets) {
    if (typeof path !== "string" || !/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/.test(path) || path.split("/").includes("..") || !(bytes instanceof Uint8Array)) {
      throw new Error("A file of the mod has a path that is not allowed, or no bytes.");
    }
    checked.set(path, bytes);
  }
  return checked;
}

/** The package Export writes: the session's mod (its patch made by the window, checked here as the patcher will) or the .bnzmap imported. */
function exportedPackage(patchText: unknown, assets: unknown): { package: ExportPackage; folder: string | null } {
  if (typeof patchText === "string") {
    parseBnzon(patchText);
    return { package: { patchText, assets: checkModAssets(assets), ...(modPreview === null ? {} : { preview: modPreview }) }, folder: exported?.folder ?? null };
  }
  return requireExport();
}

/** The checks before export of a package (editor/viewer/exportChecks.ts). */
function checksOf(open: ExportPackage): ExportCheck[] {
  return exportChecks(open, exportPackageBytes(open).length, gameFiles, installedGameVersion);
}

onRequest("viewer:exportChecks", (_event, patchText: unknown, assets: unknown): ExportCheck[] => checksOf(exportedPackage(patchText, assets).package));

/** The mandatory mod Kongrade Patcher ships (the project's patcher/modatory), for the test install. */
const SHIPPED_MODATORY = join(projectRoot, "patcher", "modatory");
/** How long a test install may take before it is stopped. */
const TEST_INSTALL_TIMEOUT_MS = 5 * 60_000;
/** A test install running (one at a time). */
let testInstalling = false;

// Export's "Test install" (editor/installTestWorker.ts): the package installed in a test, in a worker thread, after
// the mandatory mod, nothing written to the game. The window hears how far it is ("viewer:testInstallProgress").
/**
 * Runs editor/installTestWorker.ts on the package: a test install, or with `inGame` the same written as the "mods"
 * folder (the user's own set aside). The window hears how far it is ("viewer:testInstallProgress").
 */
function runInstallWorker(sender: Electron.WebContents, patchText: unknown, assets: unknown, inGame: boolean): Promise<TestInstallResult> {
  if (testInstalling) {
    throw new Error("A test install is already running.");
  }
  const folder = status.installFolder;
  if (folder === null || gameFiles === null) {
    throw new Error("Choose the recomp's folder in Parameters first: the test install reads the game's files.");
  }
  // The package made (and checked) first: a patch the patcher refuses never leaves a test "running".
  const open = exportedPackage(patchText, assets).package;
  const fileName = `${parseBnzon(open.patchText).name.replace(/[^0-9A-Za-z _.-]/g, "_")}.bnzmap`;
  const bytes = exportPackageBytes(open);
  testInstalling = true;
  return new Promise<TestInstallResult>((done) => {
    const worker = new Worker(new URL("./installTestWorker.js", import.meta.url), {
      workerData: { installFolder: folder, modatoryFolder: SHIPPED_MODATORY, bytes, fileName, inGame },
    });
    let finished = false;
    // A worker that never answers is stopped: the window always hears an end (the longest install seen: about 40 s).
    const timeout = setTimeout(() => {
      finish({ ok: false, seconds: TEST_INSTALL_TIMEOUT_MS / 1000, error: `The install did not end within ${TEST_INSTALL_TIMEOUT_MS / 60_000} minutes: it was stopped.` });
    }, TEST_INSTALL_TIMEOUT_MS);
    const finish = (result: TestInstallResult): void => {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timeout);
      testInstalling = false;
      done(result);
      void worker.terminate();
    };
    worker.on("message", (message: { progress?: TestInstallProgress; result?: TestInstallResult }) => {
      if (message.progress !== undefined && !sender.isDestroyed()) {
        sender.send("viewer:testInstallProgress", message.progress);
      }
      if (message.result !== undefined) {
        finish(message.result);
      }
    });
    worker.on("error", (error) => finish({ ok: false, seconds: 0, error: error.message }));
    worker.on("exit", (code) => {
      if (!finished) {
        finish({ ok: false, seconds: 0, error: `The test install stopped (code ${code}).` });
      }
    });
  });
}

onRequest("viewer:exportTestInstall", (event, patchText: unknown, assets: unknown): Promise<TestInstallResult> =>
  runInstallWorker(event.sender, patchText, assets, false),
);

// ---------- Test in game (patcher/inGameTest.ts) ----------

/** The recomp's program, launched for a test in game. */
const GAME_PROGRAM = "dkb.exe";
let inGameState: InGameTestState = { kind: "idle" };
/** The watch on the game while a test runs (every 3 s), or null. */
let inGameWatch: ReturnType<typeof setInterval> | null = null;

function tellInGameState(next: InGameTestState): void {
  inGameState = next;
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send("viewer:inGameTest", next);
  }
}

/** True while the game runs (Windows: its program is in the task list), as Kongrade Patcher asks. */
function gameRunning(): Promise<boolean> {
  if (process.platform !== "win32") {
    return Promise.resolve(false);
  }
  return new Promise((done) => {
    execFile(systemProgram("tasklist"), ["/FI", `IMAGENAME eq ${GAME_PROGRAM}`, "/NH", "/FO", "CSV"], { windowsHide: true }, (error, output) => {
      done(error === null && output.toLowerCase().includes(`"${GAME_PROGRAM}"`));
    });
  });
}

/**
 * Watches the game while a test holds the "mods" folder: once it is closed (seen open, or not open a minute after the
 * launch), the user's folder is put back. A file still in use: tried again at the next look.
 */
function watchInGameTest(modsFolder: string, seenOpen: boolean): void {
  if (inGameWatch !== null) {
    clearInterval(inGameWatch);
  }
  const started = Date.now();
  let seen = seenOpen;
  let looking = false;
  inGameWatch = setInterval(() => {
    if (looking) {
      return;
    }
    looking = true;
    void gameRunning().then((open) => {
      looking = false;
      seen ||= open;
      if (open || (!seen && Date.now() - started < 60_000)) {
        return;
      }
      try {
        endInGameTest(modsFolder);
      } catch (error: unknown) {
        console.error(`The mods folder could not be put back yet: ${errorText(error)}`);
        return;
      }
      if (inGameWatch !== null) {
        clearInterval(inGameWatch);
        inGameWatch = null;
      }
      tellInGameState({ kind: "restored" });
    });
  }, 3000);
}

/** A test the editor stopped during (its folder still set aside): watched again, put back once the game is closed. */
function resumeInGameTest(installFolder: string): void {
  const modsFolder = join(installFolder, "mods");
  if (inGameWatch === null && inGameTestRunning(modsFolder)) {
    tellInGameState({ kind: "playing" });
    watchInGameTest(modsFolder, true);
  }
}

// Export's "Test in game": the mod installed after the mandatory mod in place of the user's "mods" folder (set aside),
// the game launched, the folder put back once the game is closed. The window hears each step ("viewer:inGameTest").
onRequest("viewer:exportTestInGame", async (event, patchText: unknown, assets: unknown): Promise<void> => {
  const folder = status.installFolder;
  if (folder === null) {
    throw new Error("Choose the recomp's folder in Parameters first.");
  }
  const modsFolder = join(folder, "mods");
  if (inGameTestRunning(modsFolder)) {
    throw new Error("A test in game is already running: close the game first.");
  }
  if (await gameRunning()) {
    throw new Error("The game is open: close it, then test in game.");
  }
  // The game's saves copied first, as Kongrade Patcher does before an install (put back from its Parameters, Saves).
  try {
    copySaves(folder, "testInGame");
  } catch (error: unknown) {
    throw new Error(`Your saves could not be copied, so the test did not start: ${errorText(error)}`);
  }
  tellInGameState({ kind: "installing" });
  // Every failure from here on is told on the same channel as "installing", after it (never left installing).
  let result: TestInstallResult;
  try {
    result = await runInstallWorker(event.sender, patchText, assets, true);
  } catch (error: unknown) {
    result = { ok: false, seconds: 0, error: errorText(error) };
  }
  if (!result.ok) {
    // Stopped while it wrote the mods folder: the user's is put back.
    try {
      endInGameTest(modsFolder);
    } catch (error: unknown) {
      console.error(`The mods folder could not be put back: ${errorText(error)}`);
    }
    tellInGameState({ kind: "failed", error: result.error });
    return;
  }
  try {
    const game = spawn(join(folder, GAME_PROGRAM), [], { cwd: folder, detached: true, stdio: "ignore" });
    game.on("error", (error) => {
      try {
        endInGameTest(modsFolder);
      } catch {
        // Put back by the watch.
      }
      tellInGameState({ kind: "failed", error: `The game could not be launched: ${error.message}` });
    });
    game.unref();
  } catch (error: unknown) {
    endInGameTest(modsFolder);
    tellInGameState({ kind: "failed", error: `The game could not be launched: ${errorText(error)}` });
    return;
  }
  tellInGameState({ kind: "playing" });
  watchInGameTest(modsFolder, false);
});

onRequest("viewer:inGameTestState", (): InGameTestState => inGameState);

// "Restore now": the user's "mods" folder put back at once (the game closed), when the watch did not see it close.
onRequest("viewer:inGameTestRestore", async (): Promise<void> => {
  const folder = status.installFolder;
  if (folder === null) {
    return;
  }
  if (await gameRunning()) {
    throw new Error("The game is still open: close it first.");
  }
  if (inGameWatch !== null) {
    clearInterval(inGameWatch);
    inGameWatch = null;
  }
  endInGameTest(join(folder, "mods"));
  tellInGameState({ kind: "restored" });
});

onRequest("viewer:exportBnzmap", async (_event, patchText: unknown, assets: unknown): Promise<string | null> => {
  const open = exportedPackage(patchText, assets);
  // An error of the checks before export keeps it from being written (the patcher would refuse it).
  const error = checksOf(open.package).find((check) => check.level === "error");
  if (error !== undefined) {
    throw new Error("The checks before export found an error: see patch.bnzon's Checks.");
  }
  const fileName = `${parseBnzon(open.package.patchText).name.replace(/[^0-9A-Za-z _.-]/g, "_")}.bnzmap`;
  const answer = await dialog.showSaveDialog({
    title: "Export the .bnzmap",
    defaultPath: open.folder === null ? fileName : join(open.folder, fileName),
    filters: [{ name: "Mods", extensions: ["bnzmap"] }],
  });
  if (answer.canceled || answer.filePath === undefined || answer.filePath === "") {
    return null;
  }
  const temporary = `${answer.filePath}.saving`;
  writeFileSync(temporary, exportPackageBytes(open.package));
  renameSync(temporary, answer.filePath);
  return basename(answer.filePath);
});

// "New" in Create: the next Save asks for a file again.
onRequest("viewer:forgetSession", () => {
  sessionPath = null;
  modPreview = null;
});

// For checks by developers, BNZ_VIEWER_PROFILE=<folder> uses another folder (a test profile, never the user's).
const testProfile = checksSetting("BNZ_VIEWER_PROFILE");
if (testProfile !== "") {
  app.setPath("userData", resolve(testProfile));
} else {
  // An installed app keeps the same folder in the profile, whatever name the installer gives the program.
  if (app.isPackaged) {
    app.setPath("userData", join(app.getPath("appData"), EDITOR_FOLDER_NAME));
  }
  // The app was "DKB map editor" before Kongrade Editor: its folder in the profile (catalogue, texture cache, window
  // state) moves to the new name before anything opens it.
  moveOldAppFolder(app.getPath("appData"), basename(app.getPath("userData")));
}

// The 3D view's cache, when "Clear" was clicked: Chromium has not opened it yet.
clearMarkedViewCache(app.getPath("userData"));

// On Windows, the taskbar groups windows by this name (the installer gives its shortcut the same): the editor gets its own button, with its own icon.
app.setAppUserModelId("kongrade.editor");

app.whenReady().then(
  () => {
    let folder: string | null = null;
    try {
      folder = findGameInstallFolder(projectRoot, process.env);
    } catch (error: unknown) {
      status = { installFolder: null, problem: errorText(error), stages: [], start };
    }
    if (folder !== null) {
      useInstallFolder(folder);
    }
    createWindow();
  },
  (error: unknown) => {
    console.error(errorText(error));
    app.quit();
  },
);

app.on("window-all-closed", () => app.quit());
