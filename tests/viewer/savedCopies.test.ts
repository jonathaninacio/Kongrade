/**
 * What a mod keeps of its copies in a session: their cells, their digs, their materials, their priority and their wait.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import {
  withPlacementCellSize,
  withPlacementDigDepth,
  withPlacementMaterialChoice,
  withPlacementPriority,
  withPlacementWaitAnim,
} from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { asSaved } from "../support/asSaved.ts";
import { withJsonAt } from "../support/jsonQuery.ts";

/** A stratum with a copy of a rain ("p1") and a copy of a piece ("p2"). */
function twoCopies(): ModDocument {
  const place = { rotation: [0, 0, 0], scale: [1, 1, 1] } as const;
  const rain = withPlacement(newGameLayer("RaceLevelStage", 3, null), { ...place, assetKey: "soil", label: "Soil", position: [5, 18, 5] });
  return withPlacement(rain, { ...place, assetKey: "island", label: "Island", position: [0, 0, 0] });
}

test("a session keeps a copy's cell size and dig depths, and loses them when they are set back", () => {
  let document = withPlacementCellSize(withPlacementDigDepth(twoCopies(), "p1", "bare", 0.7), "p2", 0.8);
  const read = readModDocument(asSaved(document), "document");
  assert.equal(read.placements[1]?.cellSize, 0.8);
  // Some sizes of before belong to no type of piece. They are read as the next finer type, which is what the game
  // drew.
  for (const [old, read] of [[0.25, 0.5], [0.75, 0.8]] as const) {
    const saved = withJsonAt(asSaved(document), ["placements", 1, "cellSize"], old);
    assert.equal(readModDocument(saved, "document").placements[1]?.cellSize, read);
  }
  assert.deepEqual(read.placements[0]?.digDepths, { bare: 0.7 });
  document = withPlacementCellSize(withPlacementDigDepth(document, "p1", "bare", 0), "p2", null);
  assert.equal("cellSize" in (document.placements[1] ?? {}), false);
  assert.equal("digDepths" in (document.placements[0] ?? {}), false);
  const badCells = withJsonAt(asSaved(document), ["placements", 1, "cellSize"], 0.3);
  assert.throws(() => readModDocument(badCells, "document"), /cellSize/);
  const badDepths = withJsonAt(asSaved(document), ["placements", 0, "digDepths"], { bare: -1 });
  assert.throws(() => readModDocument(badDepths, "document"), /digDepths/);
});

test("a session keeps a copy's wait, and loses it when it is set back; a wrong one is refused", () => {
  let document = withPlacementWaitAnim(twoCopies(), "p1", 7);
  const read = readModDocument(asSaved(document), "document");
  assert.equal(read.placements[0]?.waitAnim, 7);
  assert.equal("waitAnim" in (read.placements[1] ?? {}), false);
  document = withPlacementWaitAnim(document, "p1", null);
  assert.equal("waitAnim" in (document.placements[0] ?? {}), false);
  for (const wrong of [-1, 2.5, 256, "7"]) {
    const bad = withJsonAt(asSaved(document), ["placements", 0, "waitAnim"], wrong);
    assert.throws(() => readModDocument(bad, "document"), /waitAnim/);
  }
});

test("a session keeps a copy's materials and priority, and loses them when they are set back; wrong ones are refused", () => {
  let document = withPlacementPriority(withPlacementMaterialChoice(twoCopies(), "p2", "Rock_Type_00", "Grass_Type_01", null), "p2", 7);
  const read = readModDocument(asSaved(document), "document");
  assert.deepEqual(read.placements[1]?.materials, { Rock_Type_00: "Grass_Type_01" });
  assert.equal(read.placements[1]?.priority, 7);
  // Null, or its own material, takes the change away. The field goes with it.
  document = withPlacementMaterialChoice(document, "p2", "Rock_Type_00", "Rock_Type_00", null);
  document = withPlacementPriority(document, "p2", null);
  assert.equal("materials" in (document.placements[1] ?? {}), false);
  assert.equal("priority" in (document.placements[1] ?? {}), false);
  for (const [key, wrong] of [
    ["materials", { Rock_Type_00: "Rock" }],
    ["materials", { Rock: "Rock_Type_00" }],
    ["priority", 1.5],
    ["priority", 1e9],
  ] as const) {
    const bad = withJsonAt(asSaved(document), ["placements", 1, key], wrong);
    assert.throws(() => readModDocument(bad, "document"), new RegExp(key));
  }
});
