/** A script made from the Script page: a block with empty lanes, placed where the user can find it. */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument, NewPlacement } from "../document/modDocument.ts";
import { DEFAULT_SCRIPT, isScriptBlock, newScriptBlock, SCRIPT_NAME } from "./scriptBlock.ts";
import { DEFAULT_LANES } from "./scriptTypes.ts";

/** How far a new block is from what it stands beside or above, in metres. */
const GAP = 3;

/** The next script of a mod. `middle` is the middle of its elements. */
export function newLaneScript(document: ModDocument, middle: Vector3): NewPlacement {
  const count = document.placements.filter(isScriptBlock).length;
  return {
    ...newScriptBlock(placeOfNextScript(document, middle)),
    label: `${SCRIPT_NAME} ${count + 1}`,
    script: { ...DEFAULT_SCRIPT, form: "lanes", lanes: DEFAULT_LANES },
  };
}

/** Beside the last script. The first one is above the arrival of a sublayer, or above the middle of another mod. */
function placeOfNextScript(document: ModDocument, middle: Vector3): Vector3 {
  const last = document.placements.filter(isScriptBlock).at(-1);
  if (last !== undefined) {
    const [x, y, z] = last.position;
    return [x + GAP, y, z];
  }
  const [x, y, z] = document.kind === "sublayer" ? document.arrival.position : middle;
  return [x, y + GAP, z];
}
