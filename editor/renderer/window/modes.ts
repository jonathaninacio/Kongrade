/**
 * The modes of the window. A mode is a kind of element that the user can see and click.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { EDIT_MODES, type EditMode } from "../../viewer/gameMap/editModes.ts";
import { modState } from "../create/modState.ts";
import { showCreateModes } from "../create/showModes.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { belongsTo, recycleModeNow, recyclePairs } from "../map/linkedPairs.ts";
import { mapState } from "../map/mapState.ts";
import { select } from "../map/selectElement.ts";
import { applyLooks } from "../scene/looks.ts";
import { updateVeil } from "../scene/modColors.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { setMode, showCopyDetails, showDetails, updateTools } from "./actions.ts";
import { modeButtons } from "./buttonTitles.ts";
import { modesBar, statusMode } from "./pageElements.ts";
import { remember } from "./remembered.ts";
import { setSettingsOpen } from "./settingsPanel.ts";
import { windowState } from "./windowState.ts";

/** Runs once, when the window opens. */
export function setUpModes(): void {
  for (const mode of EDIT_MODES) {
    const button = makeElement("button");
    button.append(icon(mode, 17), makeElement("span", text.modes[mode], "mode-name"));
    button.setAttribute("aria-label", text.modes[mode]);
    button.setAttribute("role", "tab");
    button.addEventListener("click", () => {
      setSettingsOpen(false);
      setMode(mode);
    });
    modeButtons.set(mode, button);
    modesBar.append(button);
  }
}

export function enterMode(mode: EditMode): void {
  windowState.currentMode = mode;
  remember("mode", mode);
  statusMode.textContent = text.mode(text.modes[mode]);
  for (const [buttonMode, button] of modeButtons) {
    button.classList.toggle("selected", buttonMode === mode);
    button.setAttribute("aria-selected", String(buttonMode === mode));
  }
  updateTools();
  showDrawingsOf(mode);
  updateLabels();
  showSelectionOf(mode);
}

/** The drawings of the Scene mode stay in the other modes, but they are see-through there. */
function showDrawingsOf(mode: EditMode): void {
  modeGroups.source.visible = mode === "source";
  modeGroups.area.visible = mode === "area";
  modeGroups.action.visible = mode === "action";
  if (recyclePairs.length > 0) {
    modeGroups[recycleModeNow()].add(...recyclePairs);
  }
  showCreateModes();
  applyLooks();
  updateVeil();
}

/** The selected element stays selected only when the mode can show it. */
function showSelectionOf(mode: EditMode): void {
  if (mapState.selected === null) {
    showDetails(null);
  } else if (!belongsTo(mapState.selected, mode)) {
    select(null);
  }
  if (modState.selectedCopy === null) {
    showCopyDetails();
  }
}
