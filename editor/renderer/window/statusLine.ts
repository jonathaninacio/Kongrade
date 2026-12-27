/**
 * The line at the bottom of the window: what was just done, or what went wrong.
 */

import { errorMessage } from "../../../core/errorMessage.ts";
import { text } from "../strings.ts";
import { statusText } from "./pageElements.ts";
import { windowState } from "./windowState.ts";

export function errorText(error: unknown): string {
  return `${text.error} ${errorMessage(error)}`;
}

/** After a save, "Saved" shows for one second in the status bar. Then the status bar shows again what it showed. */
export function flashSaved(fileName: string): void {
  const before = windowState.savedFlash === null ? statusText.textContent : (statusText.dataset["before"] ?? "");
  if (windowState.savedFlash !== null) {
    window.clearTimeout(windowState.savedFlash);
  }
  statusText.dataset["before"] = before;
  statusText.textContent = text.savedFlash;
  statusText.title = text.sessionSaved(fileName);
  statusText.classList.add("saved");
  windowState.savedFlash = window.setTimeout(() => {
    windowState.savedFlash = null;
    statusText.classList.remove("saved");
    statusText.title = "";
    // Another message came in the meantime, so it stays.
    if (statusText.textContent === text.savedFlash) {
      statusText.textContent = statusText.dataset["before"] ?? "";
    }
  }, 1000);
}
