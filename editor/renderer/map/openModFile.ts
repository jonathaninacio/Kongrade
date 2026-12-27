/**
 * Shows a mod of a file in View, over the game's map.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import type { PatchSummary } from "../../viewer/api/modFileTypes.ts";
import { text } from "../strings.ts";
import { openScene } from "../window/actions.ts";
import { openModButton, statusText } from "../window/pageElements.ts";
import { setSettingsOpen } from "../window/settingsPanel.ts";
import { settingsPage } from "../window/settingsUse.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { mapState } from "./mapState.ts";
import { movedPlacements, openedPlacements, updateSaveButton } from "./modEdits.ts";
import { showMod } from "./viewChoice.ts";

function useMod(mod: PatchSummary): void {
  mapState.openGameMap = null;
  mapState.openMod = mod;
  mapState.modEdits = null;
  movedPlacements.clear();
  openedPlacements.clear();
  updateSaveButton();
  mapState.chosenSublayer = null;
  showMod();
  void openScene(mod.map, mod.scenario);
}

/**
 * Opens a mod in View. A risky mod changes the maps of the game, so it only opens in the risky mode. Else a window says
 * why, and offers to open the Parameters.
 * The mode is read again first, because the Parameters may not be known yet when the app starts.
 */
export function openModFile(mod: PatchSummary): void {
  if (!mod.risky) {
    useMod(mod);
    return;
  }
  void api.settings().then((view) => {
    if (view.settings.riskyMode) {
      useMod(mod);
      return;
    }
    askConfirm(
      { title: text.risky.title, message: text.risky.refused(mod.name), confirm: text.risky.openParameters, cancel: text.risky.close, danger: false },
      (yes) => {
        if (yes) {
          setSettingsOpen(true);
          settingsPage.showTopic("about");
        }
      },
    );
  });
}

function chooseMod(): void {
  api.choosePatch().then(
    (mod) => {
      if (mod !== null) {
        openModFile(mod);
      }
    },
    (error: unknown) => {
      statusText.textContent = errorText(error);
    },
  );
}

/** Runs once, when the window opens. */
export function setUpOpenModFile(): void {
  openModButton.addEventListener("click", chooseMod);
}
