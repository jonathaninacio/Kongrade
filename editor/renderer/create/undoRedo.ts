/** Undo and Redo in Create. */

import { type EditHistory, recorded, redone, undone } from "../../viewer/document/editHistory.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { text } from "../strings.ts";
import { setModDocument } from "../window/actions.ts";
import { redoEditButton, statusText, undoEditButton } from "../window/pageElements.ts";
import { userSettings } from "../window/userSettings.ts";
import { modState } from "./modState.ts";
import { selectCopy } from "./selectElement.ts";

/**
 * Keeps the mod as it is now as a step of the history, if it changed. A drag changes the mod many times, so the step is
 * kept only at its end.
 */
function rememberEdit(): void {
  if (!modState.tryingMaterial && modState.modDocument !== modState.editHistory.present) {
    modState.editHistory = recorded(modState.editHistory, modState.modDocument, userSettings.historySteps);
    showHistoryButtons();
  }
}

export function showHistoryButtons(): void {
  undoEditButton.disabled = modState.editHistory.past.length === 0;
  redoEditButton.disabled = modState.editHistory.future.length === 0;
}

/** Shows a step of the history. The selection loses the elements that this step does not have. */
function showHistoryStep(step: EditHistory<ModDocument | null>): void {
  modState.editHistory = step;
  const ids = new Set(step.present?.placements.map((placement) => placement.id) ?? []);
  if (modState.selectedCopy !== null && !ids.has(modState.selectedCopy)) {
    selectCopy(null);
  }
  setModDocument(step.present, "history");
}

export function undoEdit(): void {
  rememberEdit();
  const step = undone(modState.editHistory);
  if (step !== null) {
    showHistoryStep(step);
    statusText.textContent = text.editUndone(step.past.length);
  }
}

export function redoEdit(): void {
  const step = redone(modState.editHistory);
  if (step !== null) {
    showHistoryStep(step);
    statusText.textContent = text.editRedone(step.future.length);
  }
}

/** Runs once, when the window opens. */
export function setUpUndoRedo(): void {
  for (const type of ["pointerup", "change", "focusout"] as const) {
    // This runs after the other answers to the event. For example, a drag ends when the button of the mouse goes
    // up.
    document.addEventListener(type, () => setTimeout(rememberEdit, 0), true);
  }
  undoEditButton.addEventListener("click", undoEdit);
  redoEditButton.addEventListener("click", redoEdit);
}
