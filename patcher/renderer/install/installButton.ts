/**
 * The button "Install": writes the mods of the list in the game, then says what was done.
 */

import { showMessage } from "../../../ui/confirmDialog.ts";
import type { InstallReport } from "../../patcherTypes.ts";
import { installButton, statusText } from "../pageElements.ts";
import { api, isRefusal } from "../patcherApi.ts";
import { shownStatus, showStatus, takeAnswer } from "../shownStatus.ts";
import { text } from "../strings.ts";
import { hideProgress, showProgress, startTimer } from "./progress.ts";
import { askToReadDisclaimer } from "./readFirst.ts";
import { playFailureSound, playSuccessSound } from "./sounds.ts";

/** Runs once, when the window opens. */
export function setUpInstall(): void {
  api.onInstallProgress(showProgress);
  installButton.addEventListener("click", () => {
    if (shownStatus()?.disclaimerAccepted === false) {
      askToReadDisclaimer();
    } else {
      void install();
    }
  });
}

async function install(): Promise<void> {
  installButton.disabled = true;
  installButton.title = text.installing;
  showProgress({ fraction: 0, step: { kind: "compress", done: 0, count: 0 } });
  statusText.textContent = text.installingTitle;
  const stopTimer = startTimer();
  const answer = await api.install();
  const duration = stopTimer();
  installButton.disabled = false;
  installButton.title = "";
  hideProgress();
  if (isRefusal(answer)) {
    statusText.textContent = text.installFailed;
    playFailureSound();
    takeAnswer(answer);
  } else {
    showReport(answer, duration);
  }
}

function showReport({ status, installed, files, setAside, successSound }: InstallReport, duration: string): void {
  statusText.textContent = text.installDone(installed.length);
  playSuccessSound(successSound);
  showStatus(status);
  const message = [text.installedReport(installed, files), ...(setAside === null ? [] : [text.setAside(setAside)]), text.startGame];
  showMessage({ title: text.installedTitle(duration), message, close: text.ok });
}
