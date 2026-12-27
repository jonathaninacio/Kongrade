/**
 * Selecting elements of a mod.
 */

import { selectionAfter } from "../../viewer/screen/selection.ts";
import { showCopySelection } from "../window/actions.ts";
import { isTunnel } from "./modElements.ts";
import { type CopyPart, modState } from "./modState.ts";

/**
 * Selects a copy of the mod, or nothing. It gets its outline, its line in the list and its properties.
 * `showProperties` opens the tab Properties. A click in the list does not, so the list stays open, as in View.
 */
export function selectCopy(id: string | null, showProperties = true, box?: CopyPart, add = false): void {
  const chosen = (modState.modDocument !== null && isTunnel(id)) || modState.modDocument?.placements.some((placement) => placement.id === id) === true
    ? id
    : null;
  // The box of a pair is the one clicked in the view. From the list, it is the same box again, or A for another pair.
  // The part of a camera works the same way.
  const cameraPart = typeof box === "object" ? box : undefined;
  const recycleBoxName = box === "source" || box === "target" ? box : undefined;
  modState.editedBox = recycleBoxName ?? (chosen === modState.selectedCopy ? modState.editedBox : "source");
  modState.editedIntroPart = cameraPart === undefined
    ? (chosen === modState.selectedCopy ? modState.editedIntroPart : "point")
    : cameraPart.view === "shot" ? "point" : cameraPart.view;
  modState.editedAimPart = cameraPart?.part ?? (chosen === modState.selectedCopy ? modState.editedAimPart : "camera");
  const barrelPart = box === "barrel" || box === "landing" ? box : undefined;
  modState.editedBarrelPart = barrelPart ?? (chosen === modState.selectedCopy ? modState.editedBarrelPart : "barrel");
  // With Shift, the element joins the selection, or leaves it. The Properties and the tools show the last one chosen.
  showCopySelection(selectionAfter(modState.copySelection, chosen, add), showProperties);
}

/** Selects several copies, after a click or a selection box. The Properties show the last one. */
export function selectCopies(ids: readonly string[], showProperties = true): void {
  const known = ids.filter((id) =>
    (modState.modDocument !== null && isTunnel(id)) || modState.modDocument?.placements.some((placement) => placement.id === id) === true);
  if (known.at(-1) !== modState.selectedCopy) {
    modState.editedBox = "source";
    modState.editedIntroPart = "point";
    modState.editedAimPart = "camera";
    modState.editedBarrelPart = "barrel";
  }
  showCopySelection(known, showProperties);
}
