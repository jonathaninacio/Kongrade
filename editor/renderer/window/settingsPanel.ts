/**
 * Opens and closes the Parameters page.
 */

import { settingsButton, settingsPageElement } from "./pageElements.ts";

export function setSettingsOpen(open: boolean): void {
  settingsPageElement.hidden = !open;
  document.body.classList.toggle("settings-open", open);
  settingsButton.classList.toggle("pressed", open);
}

/** Runs once, when the window opens. */
export function setUpSettingsPanel(): void {
  settingsButton.addEventListener("click", () => setSettingsOpen(settingsPageElement.hidden !== false));
}
