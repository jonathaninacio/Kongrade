/** The Trigger area: its card, its name, its size and its turn. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedChanges } from "../../editor/viewer/aiActions/allowedChanges.ts";
import { REGION_KEY } from "../../editor/viewer/blocks/region/regionBlock.ts";
import {
  isTriggerArea,
  newTriggerArea,
  TRIGGER_AREA_KEY,
  TRIGGER_AREA_NAME_MAX,
  TRIGGER_AREA_SIZE_LIMITS,
  triggerAreaNameRefusal,
  triggerAreasOf,
} from "../../editor/viewer/blocks/triggerArea.ts";
import { BUILT_IN_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { SCRIPT_KEY } from "../../editor/viewer/scripts/scriptBlock.ts";
import { asSaved } from "../support/asSaved.ts";

const bare = (): ModDocument => ({ ...newSublayer(), placements: [] });

test("the Trigger area card is an Essential, beside the Script's: each new area takes the next free name, its bottom 1 m under the click", () => {
  const keys = BUILT_IN_CARDS.map((card) => card.key);
  assert.equal(keys.indexOf(TRIGGER_AREA_KEY), keys.indexOf(SCRIPT_KEY) + 1);
  assert.ok(keys.includes(REGION_KEY));
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === TRIGGER_AREA_KEY);
  assert.ok(card !== undefined);
  let document = bare();
  for (let count = 0; count < 2; count++) {
    const placed = placedCard(document, card, card.name, [10, 5, -3]);
    assert.ok(typeof placed === "object");
    document = placed;
  }
  assert.deepEqual(triggerAreasOf(document).map((area) => area.label), ["Trigger area 1", "Trigger area 2"]);
  const [first] = document.placements;
  assert.deepEqual([first?.position, first?.rotation, first?.scale], [[10, 8, -3], [0, 0, 0], [10, 8, 10]]);
  assert.ok(first !== undefined && isTriggerArea(first));
  assert.deepEqual(allowedChanges(first), { move: true, rotate: "all", scale: true, delete: true });
});

test("an area may be turned, and stays within its sizes whatever stretches it; saved and read back", () => {
  let document = withPlacement(bare(), newTriggerArea(bare(), [0, 0, 0]));
  const id = document.placements[0]?.id ?? "";
  document = withPlacementTransformed(document, id, { rotation: [0, 30, 10], scale: [-20, 0, 5000] });
  assert.deepEqual([document.placements[0]?.rotation, document.placements[0]?.scale], [
    [0, 30, 10],
    [20, TRIGGER_AREA_SIZE_LIMITS[0], TRIGGER_AREA_SIZE_LIMITS[1]],
  ]);
  assert.deepEqual(readModDocument(asSaved(document), "mod").placements[0], document.placements[0]);
});

test("an area's name: 1 to 60 characters", () => {
  assert.equal(triggerAreaNameRefusal(" Statue terrace "), null);
  assert.match(triggerAreaNameRefusal("  ") ?? "", /needs a name/);
  assert.match(triggerAreaNameRefusal("x".repeat(TRIGGER_AREA_NAME_MAX + 1)) ?? "", /60 characters/);
});
