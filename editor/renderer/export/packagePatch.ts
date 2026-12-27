/**
 * The page of patch.bnzon: the details of the mod, its picture, the checks, the tests, then the text of the patch.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ModDetails } from "../../viewer/api/modFileTypes.ts";
import type { Shown } from "../../viewer/package/shownPackage.ts";
import { showLongText } from "../longText.ts";
import { text } from "../strings.ts";
import { runChecks, showChecks } from "./exportChecks.ts";
import { detailsValid, type ExportState, readModAgain, tellIfExportable } from "./exportState.ts";
import { showTests } from "./installTests.ts";
import { showFiles } from "./packageFiles.ts";
import { previewSection } from "./packagePreview.ts";

/** How long the checks wait after a letter, in milliseconds. */
const CHECKS_WAIT = 600;

export function showPatch(page: ExportState, open: Shown): void {
  const words = text.exportPage;
  const drawn = {
    patchText: makeElement("div", "", "export-text"),
    blocker: makeElement("p", "", "setting-warning export-blocker"),
    checks: makeElement("div", "", "export-checks-block"),
    tests: makeElement("div", "", "export-test-block"),
  };
  page.drawn = drawn;
  page.parts.content.append(
    sectionTitle(words.details),
    ...page.parts.detailsForm(open.details, (next) => changeDetails(page, next)),
    ...previewSection(page),
    drawn.blocker,
    sectionTitle(words.checks.title),
    drawn.checks,
    drawn.tests,
    ...leftOutSection(open.pending),
    sectionTitle(words.patchText),
    drawn.patchText,
  );
  showBlocker(page);
  showChecks(page);
  showTests(page);
  showLongText(drawn.patchText, open.patchText);
}

function sectionTitle(name: string): HTMLHeadingElement {
  return makeElement("h3", name, "export-section");
}

/** What the patch leaves out. */
function leftOutSection(pending: readonly string[]): HTMLElement[] {
  if (pending.length === 0) {
    return [];
  }
  const list = makeElement("ul", "", "export-pending");
  list.append(...pending.map((line) => makeElement("li", line)));
  return [sectionTitle(text.exportPage.notYet), list, makeElement("p", text.exportPage.notYetHelp, "muted")];
}

/** Says why the mod of the session cannot be exported. */
function showBlocker({ drawn, view }: ExportState): void {
  if (drawn.blocker !== null) {
    drawn.blocker.textContent = view?.blocker ?? "";
    drawn.blocker.hidden = (view?.blocker ?? null) === null;
  }
}

/** Gives the details that the user typed to the mod of the session. */
function changeDetails(page: ExportState, next: ModDetails): void {
  page.detailsOk = detailsValid(next);
  tellIfExportable(page);
  readModAgain(page, page.parts.changeModDetails(next));
  showChangedPatch(page);
}

/** Shows everything again except the form, because the user is typing in it. */
function showChangedPatch(page: ExportState): void {
  showBlocker(page);
  if (page.drawn.patchText !== null && page.view !== null) {
    showLongText(page.drawn.patchText, page.view.patchText);
  }
  showFiles(page);
  tellIfExportable(page);
  runChecks(page, CHECKS_WAIT);
}
