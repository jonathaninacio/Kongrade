/**
 * The Export environment's window: where the session's mod becomes its
 * .bnzmap. No 3D view, a grey back; one large card split in two: at the left the files the .bnzmap will hold
 * (patch.bnzon first, then its "assets/"), at the right the file chosen. What it shows: the session's mod (its patch,
 * made from everything Create holds, `modDraft`; its details are the ones Create's Properties show), or a .bnzmap
 * imported to take it up again. patch.bnzon shows its details, editable (the same form as Create's mod details), what
 * the patch cannot say yet, then its text; a picture is
 * shown; a text file is read; a voxel file (.vgeob) says what it holds. The menu's "Import bnzmap" and "Export bnzmap"
 * call this page's functions; Open and Save are the session's (the same as Create's: the session holds the package).
 */

import { icon, type IconName } from "../../ui/icons.ts";
import type { ModDetails, ViewerApi } from "../viewer/sceneData.ts";
import type { ExportFile, ExportFileKind, ExportRemix, ExportView } from "../viewer/exportTypes.ts";
import type { ExportCheck, InGameTestState, TestInstallProgress, TestInstallResult } from "../viewer/exportCheckTypes.ts";
import { showLongText } from "./longText.ts";
import { cropPreview } from "./previewCrop.ts";
import { text } from "./strings.ts";

export interface ExportPageParts {
  readonly files: HTMLElement;
  readonly content: HTMLElement;
  /** The details form (the one Create's Properties show), which calls `changed` at every keystroke. */
  readonly detailsForm: (shown: ModDetails, changed: (next: ModDetails) => void) => HTMLElement[];
  /** Where an element of the session's mod stands (null: not in it). */
  readonly placeOf: (id: string) => readonly number[] | null;
  /** The checks read from the mod open (editor/viewer/scriptChecks.ts), added to its package's. */
  readonly modChecks: () => readonly ExportCheck[];
  /** Writes a line in the status bar. */
  readonly status: (message: string) => void;
  /** The session's mod as its .bnzmap's draft (null: no mod in the session). */
  readonly modDraft: () => ModDraft | null;
  /** Changes the session's mod's details (as Create's Properties do); answers its patch then (null: no mod). */
  readonly changeModDetails: (next: ModDetails) => ModDraft | null;
  /** Called when whether "Export bnzmap" can be clicked changes (a package imported, its details valid). */
  readonly changed: (canExport: boolean) => void;
  /** Called once the session's mod has been written as a .bnzmap (its identity is then frozen). */
  readonly exported: () => void;
}

/** The session's mod, as the page shows it: its patch, made from everything Create holds (editor/viewer/modExport.ts). */
export interface ModDraft {
  readonly fileName: string;
  readonly patchText: string;
  readonly details: ModDetails;
  /** What the mod holds that the patch cannot say yet, one line each. */
  readonly pending: readonly string[];
  /** Why it cannot be exported yet (null: it can). */
  readonly blocker: string | null;
  /** The package's own files (the imported models' STL files), by their path below "assets/". */
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

/** What the page shows: the session's mod (its draft), or a .bnzmap imported. */
interface Shown {
  readonly source: "mod" | "imported";
  readonly fileName: string;
  readonly files: readonly ExportFile[];
  readonly patchText: string;
  readonly details: ModDetails;
  readonly mapLine: string | null;
  readonly pending: readonly string[];
  readonly blocker: string | null;
  readonly remix: ExportRemix | null;
  /** The session's mod's own files, by their name in the list ("assets/…"): shown from here, not asked of the main process. */
  readonly localFiles: ReadonlyMap<string, Uint8Array>;
  /** The same files, by their path below "assets/", written into the .bnzmap. */
  readonly assets: ReadonlyMap<string, Uint8Array>;
}

function shownOfImported(view: ExportView): Shown {
  return { source: "imported", fileName: view.fileName, files: view.files, patchText: view.patchText, details: view.details, mapLine: text.exportPage.mapLine(view.map, view.scenarios), pending: [], blocker: null, remix: view.remix, localFiles: new Map(), assets: new Map() };
}

function shownOfMod(draft: ModDraft, preview: Uint8Array | null = null): Shown {
  const file: ExportFile = { name: "patch.bnzon", size: new TextEncoder().encode(draft.patchText).length, kind: "bnzon" };
  const files: ExportFile[] = preview === null ? [file] : [file, { name: "preview.png", size: preview.length, kind: "image" }];
  const localFiles = new Map([...draft.assets].map(([path, bytes]) => [`assets/${path}`, bytes] as const));
  for (const [name, bytes] of localFiles) {
    files.push({ name, size: bytes.length, kind: "other" });
  }
  return { source: "mod", fileName: draft.fileName, files, patchText: draft.patchText, details: draft.details, mapLine: null, pending: draft.pending, blocker: draft.blocker, remix: null, localFiles, assets: draft.assets };
}

export interface ExportPage {
  importBnzmap(): void;
  exportBnzmap(): void;
  /** Shows the session's mod or the .bnzmap imported (on the way into Export, after a session was opened). */
  refresh(): void;
}

const PICTURES: Readonly<Record<ExportFileKind, IconName>> = { bnzon: "file", vgeob: "voxel", image: "scene", text: "file", other: "file" };
const IMAGE_TYPES: Readonly<Record<string, string>> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" };

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.textContent = content;
  if (className !== "") {
    made.className = className;
  }
  return made;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : String(error);
}

/** A size for people: bytes, kB, MB. */
export function sizeText(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} kB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Bytes as base64 (for a picture's data: address, the only kind the page's rules allow). */
function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

function detailsValid(details: ModDetails): boolean {
  return details.name.trim() !== "" && details.author.trim() !== "" && Number.isInteger(details.layerCount) && details.layerCount >= 1;
}

export function setUpExportPage(api: ViewerApi, parts: ExportPageParts): ExportPage {
  let view: Shown | null = null;
  let chosen = "patch.bnzon";
  /** The patch text shown under the details (made again at each change of the details). */
  let patchTextBlock: HTMLDivElement | null = null;
  /** Why the session's mod cannot be exported yet, under its details (made again with them). */
  let blockerLine: HTMLParagraphElement | null = null;
  /** Details typed but not valid (an empty name): Export waits for them. */
  let detailsOk = true;
  /** The preview of what is shown (its PNG), or null. */
  let preview: Uint8Array | null = null;
  /** The checks before export of what is shown (editor/viewer/exportChecks.ts); null: being made. */
  let checks: readonly ExportCheck[] | null = null;
  /** Where they show, under the details (made again with them). */
  let checksBlock: HTMLDivElement | null = null;
  /** Counts the checks asked: only the last answer shows. */
  let checksAsked = 0;
  let checksTimer: ReturnType<typeof setTimeout> | null = null;
  /** The test install of what is shown: not run, running (since, how far), or its result. */
  let testInstall:
    | { readonly kind: "idle" }
    | { readonly kind: "running"; readonly since: number; progress: TestInstallProgress | null }
    | { readonly kind: "done"; readonly result: TestInstallResult } = { kind: "idle" };
  /** Where it shows, under the checks (made again with them). */
  let testBlock: HTMLDivElement | null = null;
  let testTimer: ReturnType<typeof setInterval> | null = null;
  /** The test in game (main.ts): where it is, and how far its install is (since when). */
  let inGame: InGameTestState = { kind: "idle" };
  let inGameProgress: { since: number; progress: TestInstallProgress | null } | null = null;
  api.onTestInstallProgress((progress) => {
    if (testInstall.kind === "running") {
      testInstall.progress = progress;
      showTestInstall();
    } else if (inGameProgress !== null) {
      inGameProgress.progress = progress;
      showTestInstall();
    }
  });
  const takeInGame = (state: InGameTestState): void => {
    inGame = state;
    if (state.kind === "installing") {
      inGameProgress ??= { since: Date.now(), progress: null };
      testTimer ??= setInterval(showTestInstall, 1000);
    } else {
      inGameProgress = null;
      if (testTimer !== null && testInstall.kind !== "running") {
        clearInterval(testTimer);
        testTimer = null;
      }
    }
    showTestInstall();
  };
  api.onInGameTest(takeInGame);
  void api.inGameTestState().then(takeInGame);

  // The session's mod waits for what it needs (the versions, its details, no error found by the checks); a .bnzmap
  // imported for valid details and no error.
  const tell = (): void =>
    parts.changed(view !== null && detailsOk && view.blocker === null && checks !== null && !checks.some((check) => check.level === "error"));

  /** The checks before export, made again (by the main process, which reads the game's files); a moment after a change. */
  function runChecks(wait = 0): void {
    // The package changes: a test install's result was of the one before.
    forgetTestInstall();
    if (checksTimer !== null) {
      clearTimeout(checksTimer);
    }
    checksTimer = setTimeout(() => {
      checksTimer = null;
      const open = view;
      if (open === null) {
        return;
      }
      const asked = ++checksAsked;
      checks = null;
      showChecks();
      tell();
      api.exportChecks(open.source === "mod" ? open.patchText : null, open.source === "mod" ? open.assets : new Map()).then(
        (found) => {
          if (asked === checksAsked) {
            checks = open.source === "mod" ? [...found, ...parts.modChecks()] : found;
            showChecks();
            tell();
          }
        },
        (error: unknown) => parts.status(errorText(error)),
      );
    }, wait);
  }

  /** Installs what is shown in a test with Kongrade Patcher's code (editor/installTestWorker.ts); its result shows under the checks. */
  function runTestInstall(): void {
    const open = view;
    if (open === null || testInstall.kind === "running") {
      return;
    }
    testInstall = { kind: "running", since: Date.now(), progress: null };
    testTimer = setInterval(showTestInstall, 1000);
    showTestInstall();
    const settle = (result: TestInstallResult): void => {
      if (testTimer !== null) {
        clearInterval(testTimer);
        testTimer = null;
      }
      testInstall = { kind: "done", result };
      showTestInstall();
    };
    api.exportTestInstall(open.source === "mod" ? open.patchText : null, open.source === "mod" ? open.assets : new Map()).then(settle, (error: unknown) =>
      settle({ ok: false, seconds: 0, error: errorText(error) }),
    );
  }

  /** Installs what is shown in place of the user's "mods" folder (set aside) and launches the game (main.ts). */
  function runTestInGame(): void {
    const open = view;
    if (open === null || inGame.kind === "installing" || inGame.kind === "playing") {
      return;
    }
    takeInGame({ kind: "installing" });
    api.exportTestInGame(open.source === "mod" ? open.patchText : null, open.source === "mod" ? open.assets : new Map()).catch((error: unknown) =>
      takeInGame({ kind: "failed", error: errorText(error) }),
    );
  }

  /** The test in game's line: its button, where it is, "Restore now" while the game is open; its error under it. */
  function inGameRow(): HTMLElement[] {
    const words = text.exportPage.testInGame;
    const button = makeElement("button", words.button);
    button.type = "button";
    button.title = words.help;
    const busy = inGame.kind === "installing" || inGame.kind === "playing";
    button.disabled = busy || testInstall.kind === "running";
    button.addEventListener("click", runTestInGame);
    const row = makeElement("div", "", "export-test-install");
    row.append(button);
    switch (inGame.kind) {
      case "idle":
        row.append(makeElement("span", words.idle, "muted"));
        return [row];
      case "installing": {
        const seconds = inGameProgress === null ? 0 : Math.round((Date.now() - inGameProgress.since) / 1000);
        row.append(makeElement("span", words.installing(seconds, inGameProgress?.progress?.mod ?? ""), "muted"));
        return [row];
      }
      case "playing": {
        row.append(makeElement("span", words.playing, "muted"));
        const restore = makeElement("button", words.restore);
        restore.type = "button";
        restore.title = words.restoreHelp;
        restore.addEventListener("click", () => {
          api.inGameTestRestore().catch((error: unknown) => {
            parts.status(errorText(error));
          });
        });
        row.append(restore);
        return [row];
      }
      case "restored":
        row.append(makeElement("span", words.restored, "export-check-ok"));
        return [row];
      case "failed": {
        row.append(makeElement("span", words.failed, "muted"));
        const list = makeElement("ul", "", "export-checks");
        const line = makeElement("li", inGame.error, "export-check error");
        line.prepend(makeElement("span", text.exportPage.checks.error, "export-check-level"));
        list.append(line);
        return [row, list];
      }
    }
  }

  /** The test install's button and what it found: how far it is while it runs, then no error, or the patcher's error. */
  function showTestInstall(): void {
    if (testBlock === null) {
      return;
    }
    const inGameParts = inGameRow();
    const words = text.exportPage.testInstall;
    const button = makeElement("button", words.button);
    button.type = "button";
    button.title = words.help;
    button.disabled = testInstall.kind === "running" || inGame.kind === "installing";
    button.addEventListener("click", runTestInstall);
    const row = makeElement("div", "", "export-test-install");
    row.append(button);
    if (testInstall.kind === "idle") {
      row.append(makeElement("span", words.idle, "muted"));
      testBlock.replaceChildren(row, ...inGameParts);
      return;
    }
    if (testInstall.kind === "running") {
      const seconds = Math.round((Date.now() - testInstall.since) / 1000);
      row.append(makeElement("span", words.running(seconds, testInstall.progress?.mod ?? ""), "muted"));
      testBlock.replaceChildren(row, ...inGameParts);
      return;
    }
    const { result } = testInstall;
    const list = makeElement("ul", "", "export-checks");
    if (result.ok) {
      row.append(makeElement("span", words.passed(result.seconds, result.files), "export-check-ok"));
      for (const warning of result.warnings) {
        const line = makeElement("li", warning, "export-check warning");
        line.prepend(makeElement("span", text.exportPage.checks.warning, "export-check-level"));
        list.append(line);
      }
    } else {
      row.append(makeElement("span", words.failed(result.seconds), "muted"));
      const line = makeElement("li", result.error, "export-check error");
      line.prepend(makeElement("span", text.exportPage.checks.error, "export-check-level"));
      list.append(line);
    }
    testBlock.replaceChildren(row, ...(list.childElementCount === 0 ? [] : [list]), ...inGameParts);
  }

  /** What changed since the test install: its result no longer says anything (it is run again by the button). */
  function forgetTestInstall(): void {
    if (testInstall.kind === "done") {
      testInstall = { kind: "idle" };
      showTestInstall();
    }
  }

  /** The checks' lines: the errors (export waits for them to be fixed), then the warnings; or that all is well. */
  function showChecks(): void {
    if (checksBlock === null) {
      return;
    }
    const words = text.exportPage.checks;
    if (checks === null) {
      checksBlock.replaceChildren(makeElement("p", words.running, "muted"));
      return;
    }
    if (checks.length === 0) {
      checksBlock.replaceChildren(makeElement("p", words.allGood, "export-check-ok"));
      return;
    }
    const list = makeElement("ul", "", "export-checks");
    for (const check of checks) {
      const aboutBlock = check.kind === "erasedBlock" || check.kind === "tooSmallBlock";
      const line = makeElement("li", words.line(check, aboutBlock && view?.source === "mod" ? parts.placeOf(check.id) : null), `export-check ${check.level}`);
      line.prepend(makeElement("span", check.level === "error" ? words.error : words.warning, "export-check-level"));
      list.append(line);
    }
    checksBlock.replaceChildren(list);
  }

  function showFiles(): void {
    parts.files.replaceChildren();
    if (view === null) {
      parts.files.append(makeElement("p", text.exportPage.noMod, "muted export-empty"));
      return;
    }
    parts.files.append(makeElement("div", view.fileName, "export-package-name"));
    for (const file of view.files) {
      const row = makeElement("button", "", "export-file");
      row.classList.toggle("selected", file.name === chosen);
      row.title = file.name;
      row.append(icon(PICTURES[file.kind], 15), makeElement("span", file.name, "export-file-name"), makeElement("span", sizeText(file.size), "export-file-size"));
      row.addEventListener("click", () => {
        chosen = file.name;
        showFiles();
        void showContent();
      });
      parts.files.append(row);
    }
  }

  async function showContent(): Promise<void> {
    patchTextBlock = null;
    blockerLine = null;
    checksBlock = null;
    testBlock = null;
    parts.content.replaceChildren();
    const file = view?.files.find((candidate) => candidate.name === chosen);
    if (view === null || file === undefined) {
      return;
    }
    parts.content.append(makeElement("h2", file.name, "export-content-title"));
    if (file.kind === "bnzon") {
      showPatch(view);
      return;
    }
    const shown = file;
    let bytes: Uint8Array | null;
    try {
      bytes = view.localFiles.get(shown.name) ?? (await api.exportFile(shown.name));
    } catch (error: unknown) {
      parts.status(errorText(error));
      return;
    }
    // Another file was chosen meanwhile: that one shows.
    if (chosen !== shown.name || bytes === null) {
      return;
    }
    showFile(shown, bytes);
  }

  function showPatch(open: Shown): void {
    // A remix: the creations it was made from, the nearest first (read only: they are their authors').
    if (open.remix !== null) {
      parts.content.append(makeElement("h3", text.exportPage.remixOf, "export-section"));
      const list = makeElement("ul", "", "export-remix");
      for (let credit: ExportRemix | null = open.remix; credit !== null; credit = credit.remix) {
        const line = makeElement("li", text.exportPage.remixLine(credit.name, credit.version, credit.author));
        const more = [credit.contact, credit.website].filter((value): value is string => value !== null && value !== "");
        if (more.length > 0) {
          line.append(makeElement("span", ` · ${more.join(" · ")}`, "muted"));
        }
        if (credit.description !== null && credit.description !== "") {
          line.append(makeElement("p", credit.description, "muted"));
        }
        list.append(line);
      }
      parts.content.append(list);
    }
    parts.content.append(makeElement("h3", text.exportPage.details, "export-section"));
    if (open.mapLine !== null) {
      parts.content.append(makeElement("p", open.mapLine, "muted"));
    }
    parts.content.append(
      ...parts.detailsForm(open.details, (next) => {
        detailsOk = detailsValid(next);
        tell();
        if (open.source === "mod") {
          // The session's mod: its details change at once (Create's Properties show the same), the draft follows.
          const draft = parts.changeModDetails(next);
          if (draft !== null && view !== null) {
            view = { ...shownOfMod(draft, preview), fileName: view.fileName };
            if (patchTextBlock !== null) {
              showLongText(patchTextBlock, draft.patchText);
            }
            if (blockerLine !== null) {
              blockerLine.textContent = draft.blocker ?? "";
              blockerLine.hidden = draft.blocker === null;
            }
            showFiles();
            tell();
            runChecks(600);
          }
          return;
        }
        if (!detailsOk) {
          return;
        }
        api.exportDetails(next).then(
          (changed) => {
            view = shownOfImported(changed);
            if (patchTextBlock !== null) {
              showLongText(patchTextBlock, changed.patchText);
            }
            showFiles();
            tell();
            runChecks(600);
          },
          (error: unknown) => parts.status(errorText(error)),
        );
      }),
    );
    showPreviewSection();
    if (open.source === "mod") {
      blockerLine = makeElement("p", open.blocker ?? "", "setting-warning export-blocker");
      blockerLine.hidden = open.blocker === null;
      parts.content.append(blockerLine);
    }
    // The checks before export.
    parts.content.append(makeElement("h3", text.exportPage.checks.title, "export-section"));
    checksBlock = makeElement("div", "", "export-checks-block");
    testBlock = makeElement("div", "", "export-test-block");
    parts.content.append(checksBlock, testBlock);
    showChecks();
    showTestInstall();
    if (open.pending.length > 0) {
      parts.content.append(makeElement("h3", text.exportPage.notYet, "export-section"));
      const list = makeElement("ul", "", "export-pending");
      list.append(...open.pending.map((line) => makeElement("li", line)));
      parts.content.append(list, makeElement("p", text.exportPage.notYetHelp, "muted"));
    }
    parts.content.append(makeElement("h3", text.exportPage.patchText, "export-section"));
    patchTextBlock = makeElement("div", "", "export-text");
    showLongText(patchTextBlock, open.patchText);
    parts.content.append(patchTextBlock);
  }

  /**
   * The preview of the sublayer: a picture chosen on disk, the part the user chooses cut out of it
   * and resized to 275 × 154 (the size the game shows a save's picture at); Kongrade Patcher shows it on the mod's card.
   */
  function showPreviewSection(): void {
    parts.content.append(makeElement("h3", text.exportPage.preview, "export-section"));
    const box = makeElement("div", "", "export-preview");
    if (preview === null) {
      box.append(makeElement("p", text.exportPage.noPreviewYet, "muted"));
    } else {
      const picture = makeElement("img", "", "export-preview-picture");
      picture.alt = text.exportPage.preview;
      picture.src = `data:image/png;base64,${base64(preview)}`;
      box.append(picture);
    }
    const buttons = makeElement("div", "", "export-preview-buttons");
    const choose = makeElement("button", text.exportPage.choosePreview);
    choose.type = "button";
    choose.title = text.exportPage.choosePreviewHelp;
    choose.addEventListener("click", () => {
      void choosePreview().catch((error: unknown) => parts.status(errorText(error)));
    });
    buttons.append(choose);
    if (preview !== null) {
      const remove = makeElement("button", text.exportPage.removePreview);
      remove.type = "button";
      remove.addEventListener("click", () => {
        api.exportRemovePreview().then(
          () => previewChanged(null),
          (error: unknown) => parts.status(errorText(error)),
        );
      });
      buttons.append(remove);
    }
    box.append(buttons);
    parts.content.append(box);
  }

  /** A picture on disk; the user cuts the preview's shape out of it where they want (editor/renderer/previewCrop.ts). */
  async function choosePreview(): Promise<void> {
    const picture = await api.exportReadPicture();
    if (picture === null) {
      return;
    }
    const cropped = await cropPreview(picture.png, picture.width, picture.height);
    if (cropped === null) {
      return;
    }
    await api.exportSetPreview(cropped);
    previewChanged(cropped);
  }

  /** After the preview changed: the files listed and the patch shown again (its file list holds preview.png). */
  function previewChanged(next: Uint8Array | null): void {
    preview = next;
    // The preview is a file of the package: it is checked too.
    runChecks();
    if (view?.source === "mod") {
      const draft = parts.modDraft();
      if (draft !== null) {
        view = { ...shownOfMod(draft, preview), fileName: view.fileName };
      }
      showFiles();
      void showContent();
      return;
    }
    api.exportCurrent().then(
      (current) => {
        if (current !== null) {
          view = shownOfImported(current);
        }
        showFiles();
        void showContent();
      },
      (error: unknown) => parts.status(errorText(error)),
    );
  }

  function showFile(file: ExportFile, bytes: Uint8Array): void {
    parts.content.append(makeElement("p", sizeText(file.size), "muted"));
    if (file.kind === "image") {
      const ending = file.name.toLowerCase().split(".").at(-1) ?? "";
      const picture = makeElement("img", "", "export-picture");
      picture.alt = file.name;
      picture.src = `data:${IMAGE_TYPES[ending] ?? "image/png"};base64,${base64(bytes)}`;
      parts.content.append(picture);
    } else if (file.kind === "text") {
      const shown = makeElement("div", "", "export-text");
      showLongText(shown, new TextDecoder().decode(bytes));
      parts.content.append(shown);
    } else if (file.kind === "vgeob") {
      // "VGEOB", then the number of explicit cells (core/formats/vgeob.ts); the grid's size is in the piece's geometry file.
      const valid = bytes.length >= 9 && new TextDecoder().decode(bytes.subarray(0, 5)) === "VGEOB";
      const records = valid ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(5, true) : null;
      parts.content.append(makeElement("p", records === null ? text.exportPage.notVgeob : text.exportPage.vgeobCells(records)));
      parts.content.append(makeElement("p", text.exportPage.vgeobPreviewLater, "muted"));
    } else {
      parts.content.append(makeElement("p", text.exportPage.noPreview, "muted"));
    }
  }

  function show(next: Shown): void {
    view = next;
    // The preview follows what is shown (a .bnzmap imported, or the session's mod).
    void api.exportPreview().then(
      (shownPreview) => {
        preview = shownPreview;
        if (view?.source === "mod" && preview !== null) {
          const draft = parts.modDraft();
          if (draft !== null) {
            view = { ...shownOfMod(draft, preview), fileName: view.fileName };
          }
        }
        showFiles();
        void showContent();
      },
      (error: unknown) => parts.status(errorText(error)),
    );
    detailsOk = detailsValid(next.details);
    if (!next.files.some((file) => file.name === chosen)) {
      chosen = "patch.bnzon";
    }
    checks = null;
    tell();
    runChecks();
  }

  showFiles();
  tell();

  return {
    importBnzmap(): void {
      api.exportImport().then(
        (imported) => {
          if (imported !== null) {
            chosen = "patch.bnzon";
            show(shownOfImported(imported));
            parts.status(text.exportPage.imported(imported.fileName));
          }
        },
        (error: unknown) => parts.status(errorText(error)),
      );
    },
    exportBnzmap(): void {
      if (view === null || !detailsOk || view.blocker !== null || checks === null || checks.some((check) => check.level === "error")) {
        return;
      }
      api.exportBnzmap(view.source === "mod" ? view.patchText : null, view.source === "mod" ? view.assets : new Map()).then(
        (name) => {
          if (name !== null) {
            parts.status(text.exportPage.exported(name));
            if (view?.source === "mod") {
              parts.exported();
            }
          }
        },
        (error: unknown) => parts.status(errorText(error)),
      );
    },
    refresh(): void {
      api.exportCurrent().then(
        (current) => {
          // A .bnzmap imported into the session, or else the session's mod, or nothing.
          const draft = current === null ? parts.modDraft() : null;
          if (current !== null) {
            show(shownOfImported(current));
          } else if (draft !== null) {
            show(shownOfMod(draft));
          } else {
            view = null;
            showFiles();
            parts.content.replaceChildren();
            tell();
          }
        },
        (error: unknown) => parts.status(errorText(error)),
      );
    },
  };
}
