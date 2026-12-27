/**
 * The tooltips of the buttons that have a keyboard shortcut. Each one ends with its key.
 */

import type { EditMode } from "../../viewer/gameMap/editModes.ts";
import { hotkeyLabel, type Hotkeys } from "../../viewer/settings/hotkeys.ts";
import { text } from "../strings.ts";
import { activeInfoPanel, infoToggle, labelsToggle, renderToggle } from "./pageElements.ts";
import { userSettings } from "./userSettings.ts";
import { windowState } from "./windowState.ts";

export const modeButtons = new Map<EditMode, HTMLButtonElement>();

export function updateTitles(): void {
  const { labels, render, info } = text.toggles;
  for (const [mode, button] of modeButtons) {
    setTitle(button, text.modeHelp[mode], `mode-${mode}`);
  }
  setTitle(labelsToggle, windowState.labelsShown ? labels.hide : labels.show, "labels");
  setTitle(renderToggle, windowState.gameRenderShown ? render.hide : render.show, "render");
  setTitle(infoToggle, activeInfoPanel().hidden === false ? info.hide : info.show, "info");
}

function setTitle(button: HTMLButtonElement, help: string, action: keyof Hotkeys): void {
  button.title = text.withKey(help, hotkeyLabel(userSettings.hotkeys[action]));
}
