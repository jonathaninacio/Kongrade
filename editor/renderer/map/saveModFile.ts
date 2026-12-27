/**
 * Saves the mod file that is open in View, with its new details and the places of the elements that the user moved.
 */

import { showDetails } from "../window/actions.ts";
import { saveModButton, statusText } from "../window/pageElements.ts";
import { errorText, flashSaved } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { mapState } from "./mapState.ts";
import { canSave, detailsOf, movedPlacements, openedPlacements, pendingMoves, updateSaveButton } from "./modEdits.ts";
import { showMod } from "./viewChoice.ts";

/** Runs once, when the window opens. */
export function setUpSaveModFile(): void {
  saveModButton.addEventListener("click", () => {
    saveModFile().catch((error: unknown) => {
      statusText.textContent = errorText(error);
    });
  });
}

async function saveModFile(): Promise<void> {
  const mod = mapState.openMod;
  if (mod === null || !canSave()) {
    return;
  }
  const saved = await api.saveMod(mod.path, mapState.modEdits ?? detailsOf(mod), pendingMoves());
  mapState.openMod = saved;
  mapState.modEdits = null;
  // The places are written in the file now, so nothing is waiting any more.
  movedPlacements.clear();
  openedPlacements.clear();
  showMod();
  updateSaveButton();
  if (mapState.selected === null) {
    showDetails(null);
  }
  flashSaved(saved.path);
}
