/**
 * The keys of the keyboard: the shortcuts that the user can change in the Parameters, then the fixed ones.
 */

import type { Environment } from "../../viewer/screen/environments.ts";
import { actionOfHotkey, type HotkeyAction, hotkeyOf } from "../../viewer/settings/hotkeys.ts";
import { copyCopies, pasteCopies } from "../create/clipboard.ts";
import { deleteCopies } from "../create/copyActions.ts";
import { isTunnel } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { redoEdit, undoEdit } from "../create/undoRedo.ts";
import { closeMenu } from "../menus/contextMenu.ts";
import { firstPerson, renderer, setSpaceHeld } from "../scene/scene3d.ts";
import { leaveSeeThrough } from "../scene/seeThrough.ts";
import { endSelectionBox } from "../scene/selectionBox.ts";
import { setMode } from "./actions.ts";
import { armAsset } from "./chosenTool.ts";
import { setInfoVisible } from "./infoWindow.ts";
import { activeInfoPanel, settingsPageElement } from "./pageElements.ts";
import { setGameRenderShown, setLabelsShown } from "./renderOptions.ts";
import { setSettingsOpen } from "./settingsPanel.ts";
import { userSettings } from "./userSettings.ts";
import { windowState } from "./windowState.ts";

/** Runs once, when the window opens. */
export function setUpKeyboard(): void {
  document.addEventListener("keydown", endBoxWithEscape, { capture: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      stepBack(isTyping(event));
    } else if (!isTyping(event)) {
      useEditKey(event);
      useHotkey(event);
    }
  });
  document.addEventListener("keyup", ({ key }) => {
    if (key === " ") {
      setSpaceHeld(false);
    }
  });
  // The space bar can be let go in another window. The buttons of the mouse must not stay swapped.
  window.addEventListener("blur", () => setSpaceHeld(false));
}

/** A field that the user types in keeps all its keys. */
function isTyping({ target }: KeyboardEvent): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

// ---------- Escape ----------

/** During a selection by a box, Escape only gives up the box. */
function endBoxWithEscape(event: KeyboardEvent): void {
  if (windowState.boxDrag !== null && event.key === "Escape") {
    event.stopPropagation();
    renderer.domElement.releasePointerCapture(windowState.boxDrag.pointerId);
    endSelectionBox();
  }
}

/**
 * Escape closes what is open, then gives up one thing at a time: the card to place, the see-through view, the
 * selection.
 */
function stepBack(isInField: boolean): void {
  closeMenu();
  if (!settingsPageElement.hidden && !firstPerson.isActive && !isInField) {
    setSettingsOpen(false);
  }
  if (modState.armedAsset !== null) {
    armAsset(null);
  } else if (windowState.seenThrough !== null) {
    leaveSeeThrough();
  } else if (windowState.environment === "create" && modState.selectedCopy !== null) {
    selectCopy(null);
  }
}

// ---------- The keys that change the mod ----------

/** The environments that change the mod. */
const HAS_UNDO: readonly Environment[] = ["create", "script", "voxelize"];

/** Delete, copy and paste are for Create. */
function useEditKey(event: KeyboardEvent): void {
  const { environment } = windowState;
  const isCreate = environment === "create" && modState.modDocument !== null;
  const act = (isCreate ? copyKeyAction(event) : null) ?? (HAS_UNDO.includes(environment) ? undoKeyAction(event) : null);
  if (act !== null) {
    event.preventDefault();
    act();
  }
}

function copyKeyAction(event: KeyboardEvent): (() => void) | null {
  // The tunnels of a sublayer cannot be deleted.
  if (event.key === "Delete" && modState.copySelection.some((id) => !isTunnel(id))) {
    return () => deleteCopies(modState.copySelection);
  }
  if (!hasControl(event) || event.shiftKey || event.altKey) {
    return null;
  }
  const key = event.key.toLowerCase();
  if (key === "c") {
    return () => copyCopies(modState.copySelection);
  }
  return key === "v" ? () => pasteCopies(modState.viewPointer) : null;
}

/** Ctrl+Z undoes. Ctrl+Y and Ctrl+Shift+Z redo. */
function undoKeyAction(event: KeyboardEvent): (() => void) | null {
  const key = event.key.toLowerCase();
  if (!hasControl(event) || (key !== "z" && key !== "y")) {
    return null;
  }
  return key === "y" || event.shiftKey ? redoEdit : undoEdit;
}

function hasControl({ ctrlKey, metaKey }: KeyboardEvent): boolean {
  return ctrlKey || metaKey;
}

// ---------- The shortcuts of the Parameters ----------

const HOTKEY_ACTIONS: Readonly<Record<HotkeyAction, () => void>> = {
  info: () => setInfoVisible(activeInfoPanel().hidden !== false),
  labels: () => setLabelsShown(!windowState.labelsShown),
  render: () => setGameRenderShown(!windowState.gameRenderShown),
  "mode-scene": () => setMode("scene"),
  "mode-source": () => setMode("source"),
  "mode-area": () => setMode("area"),
  "mode-action": () => setMode("action"),
};

/** The environments whose view has no mode, no tags and no info window: only the shortcut of the textures is for them. */
const ONLY_RENDER: readonly Environment[] = ["voxelize"];

/** The shortcuts do nothing in first person, where the keys move the camera, and in the pages without a 3D view. */
function useHotkey(event: KeyboardEvent): void {
  if (hasControl(event) || event.altKey || firstPerson.isActive || !settingsPageElement.hidden) {
    return;
  }
  // The space bar swaps two buttons of the mouse while it is held. It must not click the button that has the focus.
  if (event.key === " " && userSettings.spaceSwapsDrag) {
    event.preventDefault();
    setSpaceHeld(true);
    return;
  }
  const key = hotkeyOf(event.key);
  const action = key === null || windowState.environment === "export" ? null : actionOfHotkey(userSettings.hotkeys, key);
  if (action !== null && (action === "render" || !ONLY_RENDER.includes(windowState.environment))) {
    event.preventDefault();
    HOTKEY_ACTIONS[action]();
  }
}
