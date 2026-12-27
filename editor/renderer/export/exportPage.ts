/**
 * The Export page: the files of the mod's package at the left, and the chosen file at the right.
 */

import type { ViewerApi } from "../../viewer/api/viewerApi.ts";
import { PATCH_FILE, type Shown, shownOf } from "../../viewer/package/shownPackage.ts";
import { text } from "../strings.ts";
import { showContent } from "./chosenFile.ts";
import { runChecks } from "./exportChecks.ts";
import {
  canExport,
  detailsValid,
  type ExportPageParts,
  type ExportState,
  NOTHING_DRAWN,
  readModAgain,
  sayErrors,
  tellIfExportable,
} from "./exportState.ts";
import { listenToTests } from "./installTests.ts";
import { showFiles } from "./packageFiles.ts";

export interface ExportPage {
  exportBnzmap(): void;
  /** Shows the package as it is now. It is called when the user comes to the page. */
  refresh(): void;
}

export function setUpExportPage(api: ViewerApi, parts: ExportPageParts): ExportPage {
  const page = emptyPage(api, parts);
  listenToTests(page);
  showFiles(page);
  tellIfExportable(page);
  return {
    exportBnzmap: () => sayErrors(page, exportPackage(page)),
    refresh: () => showCurrent(page),
  };
}

function emptyPage(api: ViewerApi, parts: ExportPageParts): ExportState {
  const page: ExportState = {
    api,
    parts,
    drawn: NOTHING_DRAWN,
    view: null,
    chosen: PATCH_FILE,
    detailsOk: true,
    preview: null,
    checks: null,
    checksAsked: 0,
    checksTimer: null,
    testInstall: { kind: "idle" },
    inGame: { kind: "idle" },
    inGameInstall: null,
    testTimer: null,
    drawContent: () => showContent(page),
  };
  return page;
}

async function exportPackage(page: ExportState): Promise<void> {
  if (page.view === null || !canExport(page)) {
    return;
  }
  const name = await page.api.exportBnzmap(page.view.patchText, page.view.assets);
  if (name !== null) {
    page.parts.status(text.exportPage.exported(name));
    page.parts.exported();
  }
}

/** Shows the mod of the session as it is now. */
function showCurrent(page: ExportState): void {
  const draft = page.parts.modDraft();
  if (draft === null) {
    showNothing(page);
  } else {
    showPackage(page, shownOf(draft, null));
  }
}

function showPackage(page: ExportState, next: Shown): void {
  page.view = next;
  page.detailsOk = detailsValid(next.details);
  if (!next.files.some(({ name }) => name === page.chosen)) {
    page.chosen = PATCH_FILE;
  }
  page.checks = null;
  tellIfExportable(page);
  runChecks(page);
  sayErrors(page, drawWithPreview(page));
}

async function drawWithPreview(page: ExportState): Promise<void> {
  page.preview = await page.api.exportPreview();
  if (page.preview !== null) {
    readModAgain(page);
  }
  showFiles(page);
  page.drawContent();
}

function showNothing(page: ExportState): void {
  page.view = null;
  showFiles(page);
  page.parts.content.replaceChildren();
  tellIfExportable(page);
}
