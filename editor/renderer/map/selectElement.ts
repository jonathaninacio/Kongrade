/**
 * Selecting an element of the game's map.
 */

import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { selectionAfter } from "../../viewer/screen/selection.ts";
import { selectAll } from "../window/actions.ts";
import { mapState } from "./mapState.ts";

/**
 * Selects an element. Null: nothing is selected. `focus` moves the camera to it. `showProperties` opens the tab
 * "Properties".
 */
export function select(clicked: SceneObject | null, focus = false, showProperties = true, add = false): void {
  // With Shift, the element joins the selection, or leaves it. The Properties show the last one chosen.
  selectAll(selectionAfter(mapState.selection, clicked, add), focus, showProperties);
}
