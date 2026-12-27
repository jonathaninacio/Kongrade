/** A script made from the Script page has its name and its place in the mod. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { newGameLayer, newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { newLaneScript } from "../../../editor/viewer/scripts/newScript.ts";
import { isScriptBlock } from "../../../editor/viewer/scripts/scriptBlock.ts";
import { DEFAULT_LANES } from "../../../editor/viewer/scripts/scriptTypes.ts";

/** The names and the places of the scripts of a mod after two new ones. */
function twoNewScripts(mod: ModDocument): (readonly [name: string, place: Vector3])[] {
  const { placements } = [1, 2].reduce((document) => withPlacement(document, newLaneScript(document, [10, 20, 30])), mod);
  return placements.filter(isScriptBlock).map(({ label, position }) => [label, position]);
}

test("the first script of a sublayer is above its arrival, and the next one is beside it", () => {
  const sublayer = newSublayer();
  const [x, y, z] = sublayer.arrival.position;
  assert.deepEqual(twoNewScripts(sublayer), [["Script 1", [x, y + 3, z]], ["Script 2", [x + 3, y + 3, z]]]);
});

test("the first script of a layer of the game is above the middle of its elements", () => {
  assert.deepEqual(twoNewScripts(newGameLayer("RaceLevelStage", 1, null)), [["Script 1", [10, 23, 30]], ["Script 2", [13, 23, 30]]]);
});

test("a new script has the lanes of the page", () => {
  const { script } = newLaneScript(newSublayer(), [0, 0, 0]);
  assert.deepEqual([script?.form, script?.lanes], ["lanes", DEFAULT_LANES]);
});
