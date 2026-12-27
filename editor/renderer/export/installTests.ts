/**
 * The two tests of an export: "Test install", which writes nothing in the game, and "Test in game", which starts it.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { InGameTestState, TestInstallResult } from "../../viewer/checks/exportCheckTypes.ts";
import { text } from "../strings.ts";
import { requestErrorText } from "../window/requestError.ts";
import { checkLine } from "./checkLine.ts";
import { type ExportState, type RunningInstall, sayErrors } from "./exportState.ts";

const SECOND = 1000;

/** Listens to the main program, which runs the tests. */
export function listenToTests(page: ExportState): void {
  page.api.onTestInstallProgress((progress) => {
    const running = page.testInstall.kind === "running" ? page.testInstall : page.inGameInstall;
    if (running !== null) {
      running.progress = progress;
      showTests(page);
    }
  });
  page.api.onInGameTest((state) => takeInGame(page, state));
  void page.api.inGameTestState().then((state) => takeInGame(page, state));
}

/** Shows the two tests again, where the page has them. */
export function showTests(page: ExportState): void {
  page.drawn.tests?.replaceChildren(...testInstallLines(page), ...inGameLines(page));
}

/** Forgets the result of the test install, because the package is no longer the one that was tested. */
export function forgetTestInstall(page: ExportState): void {
  if (page.testInstall.kind === "done") {
    page.testInstall = { kind: "idle" };
    showTests(page);
  }
}

/** Shows the tests again. While an install runs, they are shown again each second, because they count the seconds. */
function testsChanged(page: ExportState): void {
  const isInstalling = page.testInstall.kind === "running" || page.inGame.kind === "installing";
  if (isInstalling) {
    page.testTimer ??= setInterval(() => showTests(page), SECOND);
  } else if (page.testTimer !== null) {
    clearInterval(page.testTimer);
    page.testTimer = null;
  }
  showTests(page);
}

function secondsOf(running: RunningInstall | null): number {
  return running === null ? 0 : Math.round((Date.now() - running.since) / SECOND);
}

// ---------- Test install ----------

function testInstallLines(page: ExportState): HTMLElement[] {
  const words = text.exportPage.testInstall;
  const test = page.testInstall;
  const button = testButton(words.button, words.help, () => void runTestInstall(page));
  button.disabled = test.kind === "running" || page.inGame.kind === "installing";
  switch (test.kind) {
    case "idle":
      return [testRow(button, muted(words.idle))];
    case "running":
      return [testRow(button, muted(words.running(secondsOf(test), test.progress?.mod ?? "")))];
    case "done":
      return resultLines(button, test.result);
  }
}

function resultLines(button: HTMLButtonElement, result: TestInstallResult): HTMLElement[] {
  const words = text.exportPage.testInstall;
  if (!result.ok) {
    return [testRow(button, muted(words.failed(result.seconds))), problemList([checkLine("error", result.error)])];
  }
  const row = testRow(button, makeElement("span", words.passed(result.seconds, result.files), "export-check-ok"));
  const warnings = result.warnings.map((warning) => checkLine("warning", warning));
  return warnings.length === 0 ? [row] : [row, problemList(warnings)];
}

async function runTestInstall(page: ExportState): Promise<void> {
  if (page.view === null || page.testInstall.kind === "running") {
    return;
  }
  page.testInstall = { kind: "running", since: Date.now(), progress: null };
  testsChanged(page);
  const failed = (error: unknown): TestInstallResult => ({ ok: false, seconds: 0, error: requestErrorText(error) });
  const result = await page.api.exportTestInstall(page.view.patchText, page.view.assets).catch(failed);
  page.testInstall = { kind: "done", result };
  testsChanged(page);
}

// ---------- Test in game ----------

function inGameLines(page: ExportState): HTMLElement[] {
  const words = text.exportPage.testInGame;
  const { inGame, inGameInstall } = page;
  const button = testButton(words.button, words.help, () => void runTestInGame(page));
  button.disabled = isTestingInGame(page) || page.testInstall.kind === "running";
  switch (inGame.kind) {
    case "idle":
      return [testRow(button, muted(words.idle))];
    case "installing":
      return [testRow(button, muted(words.installing(secondsOf(inGameInstall), inGameInstall?.progress?.mod ?? "")))];
    case "playing": {
      const restore = testButton(words.restore, words.restoreHelp, () => sayErrors(page, page.api.inGameTestRestore()));
      return [testRow(button, muted(words.playing), restore)];
    }
    case "restored":
      return [testRow(button, makeElement("span", words.restored, "export-check-ok"))];
    case "failed":
      return [testRow(button, muted(words.failed)), problemList([checkLine("error", inGame.error)])];
  }
}

function isTestingInGame({ inGame }: ExportState): boolean {
  return inGame.kind === "installing" || inGame.kind === "playing";
}

async function runTestInGame(page: ExportState): Promise<void> {
  if (page.view === null || isTestingInGame(page)) {
    return;
  }
  takeInGame(page, { kind: "installing" });
  try {
    await page.api.exportTestInGame(page.view.patchText, page.view.assets);
  } catch (error: unknown) {
    takeInGame(page, { kind: "failed", error: requestErrorText(error) });
  }
}

function takeInGame(page: ExportState, state: InGameTestState): void {
  page.inGame = state;
  page.inGameInstall = state.kind === "installing" ? (page.inGameInstall ?? { since: Date.now(), progress: null }) : null;
  testsChanged(page);
}

// ---------- What both tests show ----------

function testButton(name: string, help: string, run: () => void): HTMLButtonElement {
  const button = makeElement("button", name);
  button.type = "button";
  button.title = help;
  button.addEventListener("click", run);
  return button;
}

function testRow(...parts: readonly HTMLElement[]): HTMLElement {
  const row = makeElement("div", "", "export-test-install");
  row.append(...parts);
  return row;
}

function muted(words: string): HTMLElement {
  return makeElement("span", words, "muted");
}

function problemList(lines: readonly HTMLElement[]): HTMLElement {
  const list = makeElement("ul", "", "export-checks");
  list.append(...lines);
  return list;
}
