/** The regions name the places of a map. They are always straight, saved in the session, and never exported. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { elementsByRegion, elementsInside } from "../../editor/viewer/blocks/region/elementsInside.ts";
import {
  isRegion,
  newRegionPlacement,
  REGION_COLOR_NAMES,
  REGION_KEY,
  REGION_SIZE_LIMITS,
  regionBox,
  regionOf,
  withoutRegions,
  withRegionColor,
  withRegionDescription,
  withRegionNamed,
} from "../../editor/viewer/blocks/region/regionBlock.ts";
import { REGION_DESCRIPTION_MAX, REGION_NAME_MAX, REGION_TASK_MAX, REGION_TASKS_MAX } from "../../editor/viewer/blocks/region/regionRefusals.ts";
import { withRegionTaskAdded, withRegionTaskDone, withRegionTaskRemoved } from "../../editor/viewer/blocks/region/regionTasks.ts";
import { BUILT_IN_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import type { ModDocument, ModPlacement } from "../../editor/viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { copiedPlacements, withPastedPlacements } from "../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { asSaved } from "../support/asSaved.ts";
import { savedWith } from "../support/jsonQuery.ts";

/** A sublayer without its own blocks. The only copies are then the ones that the test adds. */
const bare = (): ModDocument => ({ ...newSublayer(), placements: [] });

/** The document with a new region over `at`, as a click with the card Region makes it, and the id of the region. */
function withRegion(document: ModDocument, at: Vector3 = [0, 0, 0]): { document: ModDocument; id: string } {
  const made = withPlacement(document, newRegionPlacement(document, at));
  return { document: made, id: made.placements.at(-1)?.id ?? "" };
}

function regionIn(document: ModDocument | string, id: string): ModPlacement {
  assert.ok(typeof document !== "string", `refused: ${String(document)}`);
  const found = document.placements.find((placement) => placement.id === id);
  assert.ok(found !== undefined);
  return found;
}

/** The document that a change gives. When the change is refused, the test fails with the reason. */
function changed(made: ModDocument | string): ModDocument {
  assert.ok(typeof made !== "string", `refused: ${String(made)}`);
  return made;
}

test("the Region card is an Essential: a new region gets the next free name and colour, 40 × 20 × 40 m, its bottom 2 m under the click", () => {
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === REGION_KEY);
  assert.ok(card !== undefined);
  assert.equal(typeof placedCard(bare(), card, card.name, [0, 0, 0]), "object");
  let { document, id } = withRegion(bare(), [10, 5, -3]);
  const first = regionIn(document, id);
  assert.ok(isRegion(first));
  assert.equal(first.label, "Region 1");
  assert.deepEqual([first.position, first.rotation, first.scale], [[10, 13, -3], [0, 0, 0], [40, 20, 40]]);
  assert.deepEqual(regionBox(first), { low: [-10, 3, -23], high: [30, 23, 17] });
  assert.deepEqual(regionOf(first), { color: "blue", description: "", tasks: [] });
  // The next region is "Region 2". It has the first colour that no other one has.
  ({ document, id } = withRegion(document));
  assert.deepEqual([regionIn(document, id).label, regionOf(regionIn(document, id)).color], ["Region 2", "teal"]);
  // A name that is free again is given to the next region. When all the colours are taken, they come back in turn.
  document = changed(withRegionNamed(document, regionIn(document, id).id, "Beach"));
  for (let count = 0; count < REGION_COLOR_NAMES.length; count++) {
    ({ document, id } = withRegion(document));
  }
  assert.equal(document.placements.filter((placement) => placement.label === "Region 2").length, 1);
  assert.ok(REGION_COLOR_NAMES.includes(regionOf(regionIn(document, id)).color));
});

test("a region is renamed (trimmed), recoloured and described, with the window's refusals", () => {
  const { document, id } = withRegion(bare());
  assert.equal(regionIn(withRegionNamed(document, id, "  Village  "), id).label, "Village");
  assert.equal(withRegionNamed(document, id, "   "), "nameEmpty");
  assert.equal(withRegionNamed(document, id, "x".repeat(REGION_NAME_MAX + 1)), "nameLong");
  assert.equal(regionIn(withRegionNamed(document, id, "x".repeat(REGION_NAME_MAX)), id).label.length, REGION_NAME_MAX);
  assert.equal(regionOf(regionIn(withRegionColor(document, id, "amber"), id)).color, "amber");
  assert.equal(regionOf(regionIn(withRegionDescription(document, id, "The snowmen's houses."), id)).description, "The snowmen's houses.");
  assert.equal(withRegionDescription(document, id, "x".repeat(REGION_DESCRIPTION_MAX + 1)), "descriptionLong");
  // Another copy, or an unknown id, changes nothing.
  const other = withPlacement(document, { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const rock = other.placements.at(-1)?.id ?? "";
  assert.deepEqual(withRegionNamed(other, rock, "Village"), other);
  assert.deepEqual(withRegionColor(other, "p999", "red"), other);
});

test("a region's To do list: tasks added (trimmed), ticked, taken away, with the window's refusals", () => {
  let { document, id } = withRegion(bare());
  document = changed(withRegionTaskAdded(document, id, " Flatten the square "));
  document = changed(withRegionTaskAdded(document, id, "A lamp at each door"));
  document = changed(withRegionTaskDone(document, id, 0, true));
  assert.deepEqual(regionOf(regionIn(document, id)).tasks, [
    { text: "Flatten the square", done: true },
    { text: "A lamp at each door", done: false },
  ]);
  assert.equal(withRegionTaskAdded(document, id, "  "), "taskEmpty");
  assert.equal(withRegionTaskAdded(document, id, "x".repeat(REGION_TASK_MAX + 1)), "taskLong");
  assert.equal(withRegionTaskDone(document, id, 2, true), "noTask");
  assert.equal(withRegionTaskDone(document, id, -1, true), "noTask");
  assert.equal(withRegionTaskRemoved(document, id, 5), "noTask");
  document = changed(withRegionTaskRemoved(document, id, 0));
  assert.deepEqual(regionOf(regionIn(document, id)).tasks, [{ text: "A lamp at each door", done: false }]);
  for (let count = 1; count < REGION_TASKS_MAX; count++) {
    document = changed(withRegionTaskAdded(document, id, `Task ${count}`));
  }
  assert.equal(regionOf(regionIn(document, id)).tasks.length, REGION_TASKS_MAX);
  assert.equal(withRegionTaskAdded(document, id, "One more"), "tooManyTasks");
});

test("a region stays straight and within its sizes, whatever moves or stretches it", () => {
  const { document, id } = withRegion(bare());
  const turned = regionIn(withPlacementTransformed(document, id, { rotation: [10, 45, 0], scale: [-30, 0, 9000] }), id);
  const [low, high] = REGION_SIZE_LIMITS;
  assert.deepEqual([turned.rotation, turned.scale], [[0, 0, 0], [30, low, high]]);
  const moved = regionIn(withPlacementTransformed(document, id, { position: [1, 2, 3] }), id);
  assert.deepEqual([moved.position, moved.scale], [[1, 2, 3], [40, 20, 40]]);
});

test("a region is saved in the session and read back; a bad one is refused with its field", () => {
  let { document, id } = withRegion(bare());
  document = changed(withRegionDescription(changed(withRegionNamed(document, id, "Ice cave")), id, "Cold."));
  document = changed(withRegionTaskAdded(withRegionColor(document, id, "teal"), id, "Icicles"));
  assert.deepEqual(regionIn(readModDocument(asSaved(document), "mod"), id), regionIn(document, id));
  const gold = savedWith(document, id, ["region", "color"], "gold");
  assert.throws(() => readModDocument(gold, "mod"), /color must be one of blue, teal/);
  const emptyTask = savedWith(document, id, ["region", "tasks"], [{ text: "", done: false }]);
  assert.throws(() => readModDocument(emptyTask, "mod"), /tasks\[0\]\.text/);
});

test("a region copied and pasted keeps its name, colour, description and tasks", () => {
  let { document, id } = withRegion(bare());
  document = changed(withRegionTaskAdded(withRegionColor(document, id, "pink"), id, "Snow"));
  const pasted = withPastedPlacements(document, copiedPlacements(document, [id]), [10, 0, 0]);
  const copy = pasted.document.placements.at(-1);
  assert.ok(copy !== undefined && copy.id !== id);
  assert.deepEqual(regionOf(copy), regionOf(regionIn(document, id)));
});

test("Inside: the mod's elements whose place is in the region's box, the sublayer's tunnels first, no region", () => {
  const [x, y, z] = newSublayer().arrival.position;
  let made = withRegion(bare(), [x, y, z]);
  const region = made.id;
  let document = withPlacement(made.document, { assetKey: "rock", label: "Rock in", position: [x + 19, y, z], rotation: [0, 0, 0], scale: [1, 1, 1] });
  document = withPlacement(document, { assetKey: "rock", label: "Rock out", position: [x + 21, y, z], rotation: [0, 0, 0], scale: [1, 1, 1] });
  // A second region is at the same place. It is a place too, so the first one does not count it among its elements.
  made = withRegion(document, [x, y, z]);
  assert.deepEqual(
    elementsInside(made.document, region).map((element) => [element.id, element.name]),
    [
      ["arrival", "Tunnel IN"],
      [document.placements.find((placement) => placement.label === "Rock in")?.id, "Rock in"],
    ],
  );
  assert.deepEqual(elementsInside(made.document, "p999"), []);
});

test("without its regions, a document is what Export writes; without any, it is the same document", () => {
  const plain = withPlacement(bare(), { assetKey: "rock", label: "Rock", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  assert.equal(withoutRegions(plain), plain);
  const { document } = withRegion(plain);
  assert.deepEqual(withoutRegions(document).placements, plain.placements);
});

test("by region (Create's list): each region with what is inside it, one element in two regions in both, then the rest", () => {
  const [x, y, z] = newSublayer().arrival.position;
  const first = withRegion(bare(), [x, y, z]);
  let document = withPlacement(first.document, { assetKey: "rock", label: "Both", position: [x + 15, y, z], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const both = document.placements.at(-1)?.id ?? "";
  document = withPlacement(document, { assetKey: "rock", label: "Far", position: [x + 500, y, z], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const far = document.placements.at(-1)?.id ?? "";
  const second = withRegion(document, [x + 30, y, z]);
  assert.deepEqual(elementsByRegion(second.document), {
    regions: [
      { id: first.id, inside: ["arrival", both] },
      { id: second.id, inside: [both] },
    ],
    outside: ["exit", far],
  });
  // When there is no region, all the elements are outside.
  assert.deepEqual(elementsByRegion(bare()), { regions: [], outside: ["arrival", "exit"] });
});
