/**
 * Selects elements of the mod, and shows the mode where they can be seen.
 */

import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { editModeOf } from "../../viewer/gameMap/editModes.ts";
import { modesOfPlacement } from "../../viewer/lists/placementModes.ts";
import { updateLabels } from "../labels/showLabels.ts";
import { updateIsolateButton } from "../scene/isolatedElements.ts";
import { requestRender } from "../scene/renderLoop.ts";
import { leaveSeeThrough } from "../scene/seeThrough.ts";
import { setMode, showModItems, updateTools } from "../window/actions.ts";
import { windowState } from "../window/windowState.ts";
import { setCreateInfoTab } from "./createTabs.ts";
import { copyObjectOf, selectedPlacement } from "./modElements.ts";
import { modState } from "./modState.ts";
import { outlineCopy } from "./outlineCopy.ts";

/** The tools and the Properties work on the last of the selected elements. */
export function makeCopySelection(ids: string[], showProperties: boolean): void {
  modState.copySelection = ids;
  modState.selectedCopy = ids.at(-1) ?? null;
  if (windowState.seenThrough !== null && windowState.seenThrough.id !== modState.selectedCopy) {
    leaveSeeThrough();
  }
  const placement = selectedPlacement();
  if (placement !== undefined) {
    showModeOf(placement);
  }
  if (modState.selectedCopy !== null && showProperties) {
    setCreateInfoTab("properties");
  }
  outlineCopy();
  showModItems();
  updateTools();
  updateIsolateButton();
  updateLabels();
  requestRender();
}

function showModeOf(placement: ModPlacement): void {
  const object = copyObjectOf(placement);
  if (object !== null && editModeOf(object) !== windowState.currentMode) {
    setMode(editModeOf(object));
  }
  const modes = modesOfPlacement(placement);
  if (modes !== null && !modes.includes(windowState.currentMode)) {
    setMode(modes[0]);
  }
}
