/**
 * The checks of the package. They run after each change, and their results are shown under the details.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ExportCheck } from "../../viewer/checks/exportCheckTypes.ts";
import { text } from "../strings.ts";
import { checkLine } from "./checkLine.ts";
import { type ExportState, sayErrors, tellIfExportable } from "./exportState.ts";
import { forgetTestInstall } from "./installTests.ts";

/** Checks the package again. While the user types, `wait` lets them finish. It is in milliseconds. */
export function runChecks(page: ExportState, wait = 0): void {
  forgetTestInstall(page);
  if (page.checksTimer !== null) {
    clearTimeout(page.checksTimer);
  }
  page.checksTimer = setTimeout(() => {
    page.checksTimer = null;
    sayErrors(page, askForChecks(page));
  }, wait);
}

async function askForChecks(page: ExportState): Promise<void> {
  const open = page.view;
  if (open === null) {
    return;
  }
  page.checksAsked += 1;
  const asked = page.checksAsked;
  takeChecks(page, null);
  const found = await page.api.exportChecks(open.patchText, open.assets);
  if (asked === page.checksAsked) {
    takeChecks(page, [...found, ...page.parts.modChecks()]);
  }
}

function takeChecks(page: ExportState, checks: readonly ExportCheck[] | null): void {
  page.checks = checks;
  showChecks(page);
  tellIfExportable(page);
}

/** Shows the problems that were found, where the page has them. */
export function showChecks(page: ExportState): void {
  page.drawn.checks?.replaceChildren(checksContent(page));
}

function checksContent(page: ExportState): HTMLElement {
  const words = text.exportPage.checks;
  if (page.checks === null) {
    return makeElement("p", words.running, "muted");
  }
  if (page.checks.length === 0) {
    return makeElement("p", words.allGood, "export-check-ok");
  }
  const list = makeElement("ul", "", "export-checks");
  list.append(...page.checks.map((check) => checkLine(check.level, words.line(check, placeOfCheck(page, check)))));
  return list;
}

/** Where the block of a check is in the mod. Null when the check is not about a block. */
function placeOfCheck(page: ExportState, check: ExportCheck): readonly number[] | null {
  const isAboutBlock = check.kind === "erasedBlock" || check.kind === "tooSmallBlock";
  return isAboutBlock ? page.parts.placeOf(check.id) : null;
}
