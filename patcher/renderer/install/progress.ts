/**
 * The bar at the bottom of the window: how much of an install is done, and for how long it has been running.
 */

import type { InstallProgress, InstallStep } from "../../patcherTypes.ts";
import { progressBar, progressFill, progressPercent, progressTime, statusText } from "../pageElements.ts";
import { text } from "../strings.ts";

export function showProgress({ fraction, step }: InstallProgress): void {
  const percent = Math.round(fraction * 100);
  progressBar.hidden = false;
  progressFill.style.width = `${percent}%`;
  progressPercent.textContent = `${percent} %`;
  statusText.textContent = wordsOf(step);
}

export function hideProgress(): void {
  progressBar.hidden = true;
}

function wordsOf(step: InstallStep): string {
  switch (step.kind) {
    case "mod":
      return step.piece === null
        ? text.progressMod(step.name, step.index, step.count)
        : text.progressPiece(step.name, step.index, step.count, step.piece.done, step.piece.count);
    case "compress":
      return text.progressCompress(step.done, step.count);
    case "write":
      return text.progressWrite(step.count);
  }
}

/** Shows the time that passes, second by second. The function given back stops it, and says how long it took. */
export function startTimer(): () => string {
  const start = performance.now();
  const passed = (): string => text.duration((performance.now() - start) / 1000);
  const show = (): void => {
    progressTime.textContent = passed();
  };
  show();
  const timer = window.setInterval(show, 1000);
  return () => {
    window.clearInterval(timer);
    return passed();
  };
}
