/**
 * What "Undo" goes through: the open mod, and the user's own 3D models. A change of a model can change its copies in
 * the mod, so the two are always undone together.
 */

import type { ModelsAndMod } from "../../viewer/catalogue/models/modelsInMod.ts";
import { recorded, startHistory } from "../../viewer/document/editHistory.ts";
import { userSettings } from "../window/userSettings.ts";
import { modState } from "./modState.ts";

export function editedNow(): ModelsAndMod {
  return { mine: modState.myModels, document: modState.modDocument };
}

/** Keeps the present state as a step of the history. Nothing happens when nothing changed. */
export function recordStep(): void {
  const { mine, document } = modState.editHistory.present;
  if (modState.modDocument !== document || modState.myModels !== mine) {
    modState.editHistory = recorded(modState.editHistory, editedNow(), userSettings.historySteps);
  }
}

/** Starts a new history: nothing can be undone. */
export function restartHistory(): void {
  modState.editHistory = startHistory(editedNow());
}
