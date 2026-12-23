/**
 * Kongrade Patcher's main process (Electron): a separate app from the editor,
 * which uses only the core (core/) and the shared design charter (ui/). The window has no access to
 * files or to Node: it only gets the data it asks for (patcher/preload.cts), and every request is checked here.
 *
 * Its own folder in the user's profile (%APPDATA%/kongrade-patcher) holds its settings, its state, the imported mods
 * and the hidden modatory folder (patcher/modLibrary.ts).
 */

import { app, BrowserWindow, dialog, ipcMain, protocol, shell } from "electron";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import { findGameInstallFolder, isInstallFolder, openGameInstallation } from "../core/game/gameInstallation.ts";
import { inGameTestRunning } from "./inGameTest.ts";
import { copySaves, listSaveCopies, restoreSaves } from "./saveCopies.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { decodeBwav } from "../core/formats/bwav.ts";

import type { InstallWorkerDone, InstallWorkerInput, InstallWorkerMessage } from "./installMods.ts";
import { ModLibrary, type InstallItem, type InstallPlan } from "./modLibrary.ts";
import type { ImportProposal, InstallProgress, InstallReport, PatcherRefusal, PatcherStatus, SaveCopyView, SuccessSound } from "./patcherTypes.ts";
import { PROJECT_PAGE } from "../core/about/about.ts";
import { readSuiteVersion } from "../core/about/suiteVersion.ts";
import { keepLocal, ownPageRequests, PAGE_SCHEME, pageAddress } from "../core/app/localOnly.ts";
import { PATCHER_FOLDER_NAME } from "../core/app/settingsPlace.ts";
import { systemProgram } from "../core/app/systemPrograms.ts";
import { readUserFile } from "../core/app/readUserFile.ts";

/** The project's root: this file runs from build/patcher/main.js. */
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = pageAddress("patcher");
protocol.registerSchemesAsPrivileged([PAGE_SCHEME]);
/** Answers the page's requests, and only our own page's. */
const onRequest = ownPageRequests(ipcMain, PAGE);
/** A setting developers give by the environment for their checks; none in an installed app. */
const checksSetting = (name: string): string => (app.isPackaged ? "" : (process.env[name] ?? ""));
const APP_NAME = "Kongrade Patcher";
const SETTINGS_FILE_NAME = "settings.json";
/** The recomp's program: while it runs, the game is open. */
const GAME_PROGRAM = "dkb.exe";

const APP_VERSION = readSuiteVersion(projectRoot);

// Its own name and its own folder in the profile, apart from the editor's. For checks by developers,
// BNZ_PATCHER_PROFILE=<folder> uses another folder (a test profile, never the user's).
app.setName(APP_NAME);
const testProfile = checksSetting("BNZ_PATCHER_PROFILE");
app.setPath("userData", testProfile !== "" ? resolve(testProfile) : join(app.getPath("appData"), PATCHER_FOLDER_NAME));
// On Windows, the taskbar groups windows by this name (the installer gives its shortcut the same): the patcher gets its own button.
app.setAppUserModelId("kongrade.patcher");

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function settingsPath(): string {
  return join(app.getPath("userData"), SETTINGS_FILE_NAME);
}

function readSettings(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(settingsPath(), "utf-8"));
    return typeof parsed === "object" && parsed !== null ? { ...parsed } : {};
  } catch {
    return {};
  }
}

function rememberSetting(key: string, value: unknown): void {
  const settings = readSettings();
  settings[key] = value;
  const next = `${settingsPath()}.next`;
  writeFileSync(next, `${JSON.stringify(settings, null, 2)}\n`, "utf-8");
  renameSync(next, settingsPath());
}

/** A yes/no setting: true only when stored as true. */
function flagSetting(key: "disclaimerAccepted" | "riskyMode" | "modatoryLeftOut"): boolean {
  return readSettings()[key] === true;
}

/** The modatory mod is left out of the install only in the risky mode. */
function modatoryLeftOut(): boolean {
  return flagSetting("riskyMode") && flagSetting("modatoryLeftOut");
}

/** The recomp's install folder: the one chosen in Parameters, else the editor's ways (variable, local settings, around). */
function findInstallFolder(): string | null {
  const chosen = readSettings()["recompInstallFolder"];
  if (typeof chosen === "string" && chosen !== "") {
    return chosen;
  }
  try {
    return findGameInstallFolder(projectRoot, process.env);
  } catch {
    return null;
  }
}

/** True while the game runs (Windows: its program is in the task list). */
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

/** Hides a folder (Windows): the modatory folder is meant to be found only by those who look for it. */
function hideFolder(folder: string): void {
  if (process.platform === "win32") {
    execFile(systemProgram("attrib"), ["+h", folder], { windowsHide: true }, (error) => {
      if (error !== null) {
        console.error(`The folder "${folder}" could not be hidden: ${errorText(error)}`);
      }
    });
  }
}

let library: ModLibrary | null = null;
let libraryProblem: string | null = null;

async function currentStatus(): Promise<PatcherStatus> {
  const installFolder = findInstallFolder();
  const problems: string[] = [];
  if (libraryProblem !== null) {
    problems.push(libraryProblem);
  }
  let versions = { recompVersion: null as string | null, gameVersion: null as string | null };
  if (installFolder !== null) {
    if (isInstallFolder(installFolder)) {
      versions = readInstalledVersions(installFolder);
    } else {
      problems.push(`"${installFolder}" is not a recomp install folder (it has no romfs/index.json).`);
    }
  }
  let chains: PatcherStatus["chains"] = [];
  if (library !== null) {
    let modatory = null;
    try {
      modatory = library.readModatory();
    } catch (error: unknown) {
      problems.push(errorText(error));
    }
    try {
      chains = library.chains(modatory);
      problems.push(...library.unreadableMods());
    } catch (error: unknown) {
      problems.push(errorText(error));
    }
  }
  return {
    appVersion: APP_VERSION,
    installFolder,
    gameFilesFound: installFolder !== null && isInstallFolder(installFolder),
    problem: problems.length === 0 ? null : problems.join(" "),
    recompVersion: versions.recompVersion,
    gameVersion: versions.gameVersion,
    disclaimerAccepted: flagSetting("disclaimerAccepted"),
    riskyMode: flagSetting("riskyMode"),
    modatoryLeftOut: modatoryLeftOut(),
    gameRunning: await gameRunning(),
    chains,
  };
}

/** Runs a request; a failure comes back as its message, for the window to show. */
async function answer(work: () => Promise<void> | void): Promise<PatcherStatus | PatcherRefusal> {
  try {
    await work();
  } catch (error: unknown) {
    return { refused: errorText(error) };
  }
  return currentStatus();
}

function requireLibrary(): ModLibrary {
  if (library === null) {
    throw new Error(libraryProblem ?? "Kongrade Patcher's folder cannot be read.");
  }
  return library;
}

onRequest("patcher:status", () => currentStatus());

/** The mod chosen by "Import mod", while the window shows what it changes (null: none). */
let proposed: { readonly bytes: Uint8Array; readonly name: string } | null = null;

onRequest("patcher:importMod", async (): Promise<PatcherStatus | PatcherRefusal | { readonly proposal: ImportProposal }> => {
  proposed = null;
  let proposal: ImportProposal | null = null;
  const status = await answer(async () => {
    // For checks by developers: BNZ_PATCHER_IMPORT=<file.bnzmap> stands for the file chosen.
    const given = checksSetting("BNZ_PATCHER_IMPORT");
    const [path] =
      given !== ""
        ? [given]
        : (await dialog.showOpenDialog({ properties: ["openFile"], title: "Import a mod", filters: [{ name: "Mods", extensions: ["bnzmap"] }] })).filePaths;
    if (path === undefined) {
      return;
    }
    const mod = { bytes: readUserFile(path), name: basename(path) };
    const installFolder = findInstallFolder();
    const { recompVersion, gameVersion } = installFolder === null ? { recompVersion: null, gameVersion: null } : readInstalledVersions(installFolder);
    proposal = requireLibrary().proposalOf(mod.bytes, mod.name, flagSetting("riskyMode"), { game: gameVersion, recomp: recompVersion });
    proposed = mod;
  });
  return proposal === null ? status : { proposal };
});

onRequest("patcher:finishImport", (_event, choice: unknown) =>
  answer(() => {
    const mod = proposed;
    proposed = null;
    if (mod === null || (choice !== "add" && choice !== "copy")) {
      return;
    }
    requireLibrary().importChosen(mod.bytes, mod.name, flagSetting("riskyMode"), choice === "copy");
  }),
);

onRequest("patcher:reorder", (_event, map: unknown, ids: unknown) =>
  answer(() => {
    if (typeof map !== "string" || !Array.isArray(ids) || !ids.every((id): id is string => typeof id === "string")) {
      throw new Error("The new order is not a map and a list of mods.");
    }
    requireLibrary().reorder(map, ids);
  }),
);

// Remove: the mod's copy in the patcher's folder goes to the recycle bin (never deleted outright), then off the list.
onRequest("patcher:removeMod", (_event, id: unknown) =>
  answer(async () => {
    if (typeof id !== "string") {
      throw new Error("The mod to remove is not named.");
    }
    const current = requireLibrary();
    await shell.trashItem(current.fileOf(id));
    current.remove(id);
  }),
);

/**
 * The sound the window plays after a successful install (DK's short, festive "Pv_TalkBanana_02"; the "oh banana" jingle of a bananamond
 * was too long), read from the user's own game: no game file is in Kongrade. Null when it cannot be read: the window then plays
 * nothing (its monkey cry is for a failed install).
 */
const SUCCESS_SOUND = "Sound/Resource/Stream/Pv_TalkBanana_02.bwav";

function readSuccessSound(rom: RomfsReader): SuccessSound | null {
  try {
    return rom.has(SUCCESS_SOUND) ? decodeBwav(rom.readFile(SUCCESS_SOUND)) : null;
  } catch {
    return null;
  }
}

/**
 * Runs patcher/installWorker.ts: the install in a worker thread, so that the window never freezes while the voxel
 * pieces are built. `onProgress` hears how far it has gone.
 */
function installInWorker(input: InstallWorkerInput, onProgress: (progress: InstallProgress) => void): Promise<InstallWorkerDone> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./installWorker.js", import.meta.url), { workerData: input });
    let ended = false;
    worker.on("message", (message: InstallWorkerMessage) => {
      if ("progress" in message) {
        onProgress(message.progress);
      } else if ("done" in message) {
        ended = true;
        resolve(message.done);
      } else {
        ended = true;
        reject(new Error(message.error));
      }
    });
    worker.on("error", (error) => {
      ended = true;
      reject(error);
    });
    worker.on("exit", (code) => {
      if (!ended) {
        reject(new Error(`The install stopped before its end (code ${code}).`));
      }
    });
  });
}

// Install: the list's mods applied on the user's own game files, written into the recomp's "mods" folder (game closed).
onRequest("patcher:install", async (event): Promise<InstallReport | PatcherRefusal> => {
  try {
    const shelf = requireLibrary();
    if (!flagSetting("disclaimerAccepted")) {
      throw new Error('Read the disclaimer first: in Parameters, at Disclaimer, then click "I have read and I accept".');
    }
    const installFolder = findInstallFolder();
    if (installFolder === null || !isInstallFolder(installFolder)) {
      throw new Error("Choose the recomp's install folder in Parameters first.");
    }
    if (await gameRunning()) {
      throw new Error("The game is open: close it, then install.");
    }
    const installation = openGameInstallation(installFolder);
    if ("problem" in installation) {
      throw new Error(installation.problem);
    }
    const plan: InstallPlan = shelf.installPlan(modatoryLeftOut() ? null : shelf.readModatory(), flagSetting("riskyMode"));
    const items: readonly InstallItem[] = plan.items;
    const modsFolder = installation.modsFolder;
    // Kongrade Editor's test in game holds the "mods" folder: the user's own comes back when the game is closed.
    if (inGameTestRunning(modsFolder)) {
      throw new Error("Kongrade Editor is testing a mod in the game: close the game (the editor then puts your mods folder back), then install.");
    }
    // The game's saves copied first (Parameters, Saves puts one back); no install without it.
    try {
      copySaves(installFolder, "install");
    } catch (error: unknown) {
      throw new Error(`Your saves could not be copied, so nothing was installed: ${errorText(error)}`);
    }
    // In a worker thread, step by step: the window's progress bar moves while the mods are applied and written.
    const outcome = await installInWorker({ installFolder, items, modsFolder }, (progress) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send("patcher:installProgress", progress);
      }
    });
    shelf.recordInstalled(items);
    const successSound = readSuccessSound(new RomfsReader(installation));
    return {
      status: await currentStatus(),
      installed: items.map((item) => item.name),
      files: outcome.files,
      setAside: outcome.setAside,
      successSound,
    };
  } catch (error: unknown) {
    return { refused: errorText(error) };
  }
});

// Parameters, Saves: the copies of the game's saves (patcher/saveCopies.ts), and Restore (the game closed).
/** The save copies after `work`, or what refused it. */
async function copiesAnswer(work: () => Promise<SaveCopyView[]> | SaveCopyView[]): Promise<SaveCopyView[] | PatcherRefusal> {
  try {
    return await work();
  } catch (error: unknown) {
    return { refused: errorText(error) };
  }
}

onRequest("patcher:saveCopies", () =>
  copiesAnswer(() => {
    const installFolder = findInstallFolder();
    return installFolder === null ? [] : listSaveCopies(installFolder);
  }),
);

onRequest("patcher:restoreSaves", (_event, name: unknown) =>
  copiesAnswer(async () => {
    const installFolder = findInstallFolder();
    if (installFolder === null || typeof name !== "string") {
      throw new Error("Choose the recomp's install folder in Parameters first.");
    }
    if (await gameRunning()) {
      throw new Error("The game is open: close it, then put your saves back.");
    }
    restoreSaves(installFolder, name);
    return listSaveCopies(installFolder);
  }),
);

// The project's page, in the user's browser: the address is ours, whatever the window asks.
onRequest("patcher:openProjectPage", () => shell.openExternal(PROJECT_PAGE));

onRequest("patcher:acceptDisclaimer", () => answer(() => rememberSetting("disclaimerAccepted", true)));

onRequest("patcher:setRiskyMode", (_event, on: unknown) =>
  answer(() => {
    if (typeof on !== "boolean") {
      throw new Error("The risky mode is on or off.");
    }
    rememberSetting("riskyMode", on);
    // Out of the risky mode, the modatory mod is always installed again.
    if (!on) {
      rememberSetting("modatoryLeftOut", false);
    }
  }),
);

onRequest("patcher:setModatoryLeftOut", (_event, leftOut: unknown) =>
  answer(() => {
    if (typeof leftOut !== "boolean") {
      throw new Error("The mandatory mod is left out or not.");
    }
    if (leftOut && !flagSetting("riskyMode")) {
      throw new Error("Only the risky mode (Parameters, About) can leave the mandatory mod out of the install.");
    }
    rememberSetting("modatoryLeftOut", leftOut);
  }),
);

onRequest("patcher:chooseInstallFolder", () =>
  answer(async () => {
    const chosen = await dialog.showOpenDialog({ properties: ["openDirectory"], title: "Recomp install folder" });
    const folder = chosen.filePaths[0];
    if (chosen.canceled || folder === undefined) {
      return;
    }
    if (!isInstallFolder(folder)) {
      throw new Error(`"${folder}" is not a recomp install folder (it has no romfs/index.json).`);
    }
    rememberSetting("recompInstallFolder", folder);
  }),
);

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 760,
    minHeight: 480,
    title: APP_NAME,
    // The patcher's icon (patcher/icon/: the banana and hammer in colour, drawn from app-icon.svg); Windows
    // takes the .ico.
    icon: join(projectRoot, "patcher", "icon", process.platform === "win32" ? "app-icon.ico" : "app-icon.png"),
    backgroundColor: "#eef0f3",
    webPreferences: {
      preload: join(projectRoot, "build", "patcher", "preload.cjs"),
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
  keepLocal(window.webContents.session, projectRoot, "patcher");
  // Back on the window, the game may have been opened or closed meanwhile: the window asks the status again.
  window.on("focus", () => window.webContents.send("patcher:refresh"));
  void window.loadURL(PAGE);
  captureForChecks(window);
}

/**
 * For checks by developers: with BNZ_PATCHER_CAPTURE=<file.png>, the patcher saves a picture of its window once the
 * page has drawn its mods, then closes. BNZ_PATCHER_CAPTURE_CLICKS=<id,id…> first clicks those elements, in order (to
 * picture Parameters: "parameters,parameters-topic-about").
 */
function captureForChecks(window: BrowserWindow): void {
  const target = checksSetting("BNZ_PATCHER_CAPTURE");
  if (target === "") {
    return;
  }
  window.webContents.once("did-finish-load", () => {
    setTimeout(() => {
      const clicks = (process.env["BNZ_PATCHER_CAPTURE_CLICKS"] ?? "").split(",").filter((id) => id !== "");
      const script = clicks.map((id) => `document.getElementById(${JSON.stringify(id)})?.click();`).join("");
      void window.webContents
        .executeJavaScript(script)
        .then(() => new Promise((done) => setTimeout(done, 300)))
        .then(() => window.webContents.capturePage())
        .then((picture) => {
          writeFileSync(resolve(target), picture.toPNG());
          app.quit();
        });
    }, 2000);
  });
}

app.whenReady().then(
  () => {
    try {
      // The modatory mod shipped with the patcher: patcher/modatory, beside build/patcher where this file runs from.
      library = new ModLibrary(app.getPath("userData"), join(dirname(fileURLToPath(import.meta.url)), "..", "..", "patcher", "modatory"));
      if (library.makeModatoryFolder()) {
        hideFolder(library.modatoryFolder);
      }
    } catch (error: unknown) {
      libraryProblem = errorText(error);
    }
    if (!existsSync(app.getPath("userData"))) {
      libraryProblem ??= `Kongrade Patcher's folder "${app.getPath("userData")}" cannot be made.`;
    }
    createWindow();
  },
  (error: unknown) => {
    console.error(errorText(error));
    app.quit();
  },
);

app.on("window-all-closed", () => app.quit());
