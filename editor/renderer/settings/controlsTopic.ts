/**
 * The Controls topic: the mouse, then the shortcuts of the keyboard.
 */

import { icon, mouseLayoutPicture } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { DEFAULT_HOTKEYS, HOTKEY_ACTIONS, hotkeyLabel } from "../../viewer/settings/hotkeys.ts";
import { MOUSE_LAYOUT_BUTTONS, MOUSE_LAYOUTS } from "../../viewer/settings/mouseMoves.ts";
import { text } from "../strings.ts";
import { settingBox, settingHelp, settingRow } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";
import { viewSpeeds } from "./viewSpeeds.ts";

export function controlsTopic(shown: ShownSettings): HTMLElement[] {
  const words = text.settingsPage;
  const { settings, actions } = shown;
  const reset = makeElement("button", words.resetHotkeys);
  reset.addEventListener("click", () => actions.change({ hotkeys: DEFAULT_HOTKEYS }));
  return [
    makeElement("h3", words.mouseTitle),
    mouseLayouts(shown),
    mouseLegend(),
    settingHelp(words.mouseAlways),
    viewSpeeds(shown),
    settingBox("space-swaps-drag", words.spaceSwapsDrag, words.spaceSwapsDragHelp, settings.spaceSwapsDrag, (spaceSwapsDrag) =>
      actions.change({ spaceSwapsDrag })),
    makeElement("h3", words.keyboardTitle),
    shortcuts(shown),
    reset,
    settingHelp(words.hotkeysHelp),
    settingHelp(words.escapeKey),
  ];
}

/** A card for each way to use the mouse: its picture shows what the buttons do. */
function mouseLayouts({ settings, actions }: ShownSettings): HTMLElement {
  const cards = makeElement("div", "", "mouse-layouts");
  cards.append(
    ...MOUSE_LAYOUTS.map((layout) => {
      const card = makeElement("button", "", "mouse-layout");
      card.id = `mouse-layout-${layout}`;
      card.classList.toggle("pressed", layout === settings.mouseLayout);
      card.append(mouseLayoutPicture(MOUSE_LAYOUT_BUTTONS[layout]), makeElement("span", text.settingsPage.mouseLayouts[layout]));
      card.addEventListener("click", () => actions.change({ mouseLayout: layout }));
      return card;
    }),
  );
  return settingRow(text.settingsPage.mouseLayout, cards);
}

/** What the two icons on the pictures of the mouse mean. */
function mouseLegend(): HTMLElement {
  const { mouseRotate, mousePan } = text.settingsPage;
  const legend = makeElement("div", "", "mouse-legend");
  for (const [name, words] of [["rotate", mouseRotate], ["move", mousePan]] as const) {
    const item = makeElement("span");
    item.append(icon(name, 16), makeElement("span", words));
    legend.append(item);
  }
  return legend;
}

/** Each shortcut with its key. A click on the key waits for a new one, and a second click stops waiting. */
function shortcuts({ settings, recording, recordFor }: ShownSettings): HTMLElement {
  const words = text.settingsPage;
  const table = makeElement("div", "", "hotkeys");
  for (const action of HOTKEY_ACTIONS) {
    const isRecording = recording === action;
    const key = settings.hotkeys[action];
    const button = makeElement("button", isRecording ? words.pressKey : key === "" ? words.noKey : hotkeyLabel(key));
    button.id = `hotkey-${action}`;
    button.classList.toggle("recording", isRecording);
    button.addEventListener("click", () => recordFor(isRecording ? null : action));
    table.append(makeElement("div", words.hotkeyActions[action]), button);
  }
  return table;
}
