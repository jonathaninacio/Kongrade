/**
 * What the Export page shows now: the package of the mod, its checks, and the tests run on it.
 */

import type { ModDetails } from "../../viewer/api/modFileTypes.ts";
import type { ViewerApi } from "../../viewer/api/viewerApi.ts";
import type { ExportCheck, InGameTestState, TestInstallProgress, TestInstallResult } from "../../viewer/checks/exportCheckTypes.ts";
import { type ModDraft, type Shown, shownOf } from "../../viewer/package/shownPackage.ts";
import { requestErrorText } from "../window/requestError.ts";

export interface ExportPageParts {
  readonly files: HTMLElement;
  readonly content: HTMLElement;
  /** Makes the form with the details of the mod. It calls `changed` after each letter. */
  readonly detailsForm: (shown: ModDetails, changed: (next: ModDetails) => void) => HTMLElement[];
  /** The place of an element of the mod. Null when the mod does not have it. */
  readonly placeOf: (id: string) => readonly number[] | null;
  /** The problems that the scripts of the mod have. */
  readonly modChecks: () => readonly ExportCheck[];
  /** Writes a line at the bottom of the window. */
  readonly status: (message: string) => void;
  /** The mod of the session, ready to be a package. Null when the session has no mod. */
  readonly modDraft: () => ModDraft | null;
  /** Gives the mod new details, then answers as `modDraft` does. */
  readonly changeModDetails: (next: ModDetails) => ModDraft | null;
  /** Called when "Export bnzmap" becomes possible, or impossible. */
  readonly changed: (canExport: boolean) => void;
  /** Called once the mod of the session is written as a .bnzmap. */
  readonly exported: () => void;
}

/** Writes an error of a request at the bottom of the window. */
export function sayErrors(page: ExportState, request: Promise<void>): void {
  request.catch((error: unknown) => page.parts.status(requestErrorText(error)));
}

export function detailsValid({ name, author, layerCount }: ModDetails): boolean {
  return name.trim() !== "" && author.trim() !== "" && Number.isInteger(layerCount) && layerCount >= 1;
}

/** An install that is running. */
export interface RunningInstall {
  /** When it started, as `Date.now()` gives it. */
  readonly since: number;
  progress: TestInstallProgress | null;
}

/** The parts of the page that are drawn alone when they change. Null when the page does not show them. */
export interface DrawnParts {
  readonly patchText: HTMLElement | null;
  readonly blocker: HTMLElement | null;
  readonly checks: HTMLElement | null;
  readonly tests: HTMLElement | null;
}

export const NOTHING_DRAWN: DrawnParts = { patchText: null, blocker: null, checks: null, tests: null };

export interface ExportState {
  readonly api: ViewerApi;
  readonly parts: ExportPageParts;
  drawn: DrawnParts;
  /** Null when the session has no mod. */
  view: Shown | null;
  /** The name of the file that is shown at the right. */
  chosen: string;
  /** False while a needed field of the form is empty. */
  detailsOk: boolean;
  /** The picture of the mod, as a PNG file. */
  preview: Uint8Array | null;
  /** Null while the checks run. */
  checks: readonly ExportCheck[] | null;
  /** How many times the checks were asked for. An answer that is not the last one is forgotten. */
  checksAsked: number;
  checksTimer: ReturnType<typeof setTimeout> | null;
  testInstall: { readonly kind: "idle" } | ({ readonly kind: "running" } & RunningInstall) | { readonly kind: "done"; readonly result: TestInstallResult };
  inGame: InGameTestState;
  /** The install that comes before the test in game. */
  inGameInstall: RunningInstall | null;
  testTimer: ReturnType<typeof setInterval> | null;
  /** Shows the chosen file again. */
  readonly drawContent: () => void;
}

/** Whether the package can be exported. An error found by the checks keeps it from being exported. */
export function canExport({ view, detailsOk, checks }: ExportState): boolean {
  return view !== null && detailsOk && view.blocker === null && checks !== null && !checks.some(({ level }) => level === "error");
}

export function tellIfExportable(page: ExportState): void {
  page.parts.changed(canExport(page));
}

/** Takes the mod of the session as it is now. */
export function readModAgain(page: ExportState, draft: ModDraft | null = page.parts.modDraft()): void {
  if (page.view !== null && draft !== null) {
    page.view = { ...shownOf(draft, page.preview), fileName: page.view.fileName };
  }
}
