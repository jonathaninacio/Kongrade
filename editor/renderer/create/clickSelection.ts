/**
 * Selecting an element of a mod by a click: an element of a group selects its whole group.
 */

import { clickedCopies } from "../../viewer/document/groups.ts";
import { selectionAfterGroup } from "../../viewer/screen/selection.ts";
import { isTunnel } from "./modElements.ts";
import { type CopyPart, modState } from "./modState.ts";
import { selectCopies, selectCopy } from "./selectElement.ts";

/**
 * A click on an element, in the view, on its tag or in the list. An element of a group selects the whole group. With
 * Shift, the element or the group joins the selection, or leaves it. Null: nothing is selected.
 */
export function selectClickedCopy(id: string | null, add: boolean, box?: CopyPart): void {
  const members = id === null || modState.modDocument === null || isTunnel(id) ? [] : clickedCopies(modState.modDocument, id);
  if (members.length > 1) {
    selectCopies(selectionAfterGroup(modState.copySelection, members, add));
  } else {
    selectCopy(id, true, box, add);
  }
}
