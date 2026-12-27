/**
 * The groups of elements: how they are made, named, selected, saved and moved together.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { affineOf, type Placement } from "../../core/geometry/affine.ts";
import { nearestTurn, placementOf } from "../../core/geometry/placementOf.ts";
import { CUSTOM_RAIN_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { newRecyclePair } from "../../editor/viewer/blocks/recycleVoxel.ts";
import { elementName } from "../../editor/viewer/document/elementNames.ts";
import {
  clickedCopies,
  groupMembers,
  groupNames,
  groupOfSelection,
  withAddedToGroup,
  withGroup,
  withGroupRenamed,
  withoutGroup,
} from "../../editor/viewer/document/groups.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { moveBetween, movedWithGroup } from "../../editor/viewer/document/moveWithGroup.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { copiedPlacements, withPastedPlacements } from "../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements, withPlacementRenamed } from "../../editor/viewer/document/removePlacements.ts";
import { selectionAfterGroup } from "../../editor/viewer/screen/selection.ts";
import { asSaved } from "../support/asSaved.ts";
import { withJsonAt } from "../support/jsonQuery.ts";
import { elementWithId } from "../support/modElements.ts";
import { present } from "../support/present.ts";

/** A new sublayer without its return cannon. The only copies are then the ones that the test adds. */
const bareSublayer = (): ReturnType<typeof newSublayer> => ({ ...newSublayer(), placements: [] });

function withCopies(count: number): ModDocument {
  let document: ModDocument = bareSublayer();
  for (let index = 0; index < count; index++) {
    document = withPlacement(document, { assetKey: "asset", label: `Copy ${index + 1}`, position: [index * 10, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  }
  return document;
}

function grouped(document: ModDocument, ids: string[]): { document: ModDocument; name: string } {
  const made = withGroup(document, ids);
  assert.ok(made !== null);
  return made;
}

test("a selection becomes a group named Group001, then Group002", () => {
  const first = grouped(withCopies(5), ["p1", "p2"]);
  assert.equal(first.name, "Group001");
  assert.deepEqual(groupMembers(first.document, "Group001"), ["p1", "p2"]);
  const second = grouped(first.document, ["p3", "p4"]);
  assert.equal(second.name, "Group002");
  assert.deepEqual(groupNames(second.document), ["Group001", "Group002"]);
  assert.equal(withGroup(withCopies(3), ["p1"]), null, "one copy is no group");
});

test("grouping a copy of a group takes its whole group in: no group within a group", () => {
  const first = grouped(withCopies(4), ["p1", "p2"]);
  const second = grouped(first.document, ["p2", "p3"]);
  assert.deepEqual(groupMembers(second.document, second.name), ["p1", "p2", "p3"]);
  assert.deepEqual(groupNames(second.document), [second.name]);
});

test("a click on a copy of a group selects the whole group, the copy clicked last", () => {
  const { document } = grouped(withCopies(4), ["p1", "p2", "p3"]);
  assert.deepEqual(clickedCopies(document, "p2"), ["p1", "p3", "p2"]);
  assert.deepEqual(clickedCopies(document, "p4"), ["p4"]);
  assert.equal(groupOfSelection(document, ["p3", "p1", "p2"]), "Group001");
  assert.equal(groupOfSelection(document, ["p1", "p2"]), null, "part of a group is not the group");
  assert.equal(groupOfSelection(document, ["p4"]), null);
});

test("ungrouping leaves the copies where they are; a group left with one copy ends", () => {
  const { document } = grouped(withCopies(3), ["p1", "p2"]);
  const apart = withoutGroup(document, "Group001");
  assert.deepEqual(groupNames(apart), []);
  assert.deepEqual(apart.placements.map((placement) => placement.position), document.placements.map((placement) => placement.position));
  const alone = withoutPlacements(document, ["p1"]);
  assert.equal(alone.placements.find((placement) => placement.id === "p2")?.group, undefined);
});

test("a group is kept in the session, and a wrong group name is refused", () => {
  const { document } = grouped(withCopies(2), ["p1", "p2"]);
  const read = readModDocument(asSaved(document), "mod");
  assert.deepEqual(groupMembers(read, "Group001"), ["p1", "p2"]);
  // "Rename…" takes any name that is not too long.
  const broken = withJsonAt(asSaved(document), ["placements", 0, "group"], "x".repeat(61));
  assert.throws(() => readModDocument(broken, "mod"), /mod\.placements\[0\]\.group must be a group's name/);
});

test("a group moved, turned and stretched around its centre takes each copy with it", () => {
  const standIn = (position: Placement["position"], rotation: Placement["rotation"], scale: Placement["scale"]): Placement => ({ position, rotation, scale });
  const centre = standIn([5, 0, 0], [0, 0, 0], [1, 1, 1]);
  const copyA = standIn([0, 0, 0], [0, 0, 0], [1, 1, 1]);
  const copyB = standIn([10, 0, 0], [0, 30, 0], [2, 2, 2]);
  const moved = moveBetween(centre, standIn([5, 3, -4], [0, 0, 0], [1, 1, 1]));
  assert.deepEqual(movedWithGroup(copyB, moved), { position: [10, 3, -4], rotation: [0, 30, 0], scale: [2, 2, 2] });
  // The group turns by 90 degrees around the vertical. The first copy was 5 m on the left of the middle, and it is now
  // 5 m behind it.
  const turned = moveBetween(centre, standIn([5, 0, 0], [0, 90, 0], [1, 1, 1]));
  assert.deepEqual(movedWithGroup(copyA, turned), { position: [5, 0, 5], rotation: [0, 90, 0], scale: [1, 1, 1] });
  assert.deepEqual(movedWithGroup(copyB, turned).rotation, [0, 120, 0]);
  // The group is stretched twice. The second copy is then twice as far from the middle, and twice as large.
  const stretched = moveBetween(centre, standIn([5, 0, 0], [0, 0, 0], [2, 2, 2]));
  assert.deepEqual(movedWithGroup(copyB, stretched), { position: [15, 0, 0], rotation: [0, 30, 0], scale: [4, 4, 4] });
  assert.deepEqual(movedWithGroup(copyB, moveBetween(centre, centre)), copyB, "a group that does not move leaves its copies as they are");
});

test("a turn comes back with the numbers that the user typed", () => {
  const typed: Placement["rotation"][] = [[20, -35, 70], [0, 120, 0], [10, 90, 0], [0, 90, 30], [15, -90, 40], [0, 90, 180]];
  for (const rotation of typed) {
    const read = placementOf(affineOf({ position: [1, 2, 3], rotation, scale: [1, 2, 3] }));
    nearestTurn(read.rotation, rotation).forEach((angle, axis) => assert.ok(
      Math.abs(angle - (rotation[axis] ?? NaN)) < 1e-6,
      `${rotation.join(", ")}: ${read.rotation.join(", ")}`,
    ));
  }
});

test("Shift+click on a copy of a group: the whole group joins the selection, or leaves it when all in", () => {
  assert.deepEqual(selectionAfterGroup(["p9"], ["p1", "p2"], false), ["p1", "p2"]);
  assert.deepEqual(selectionAfterGroup(["p9"], ["p1", "p2"], true), ["p9", "p1", "p2"]);
  assert.deepEqual(selectionAfterGroup(["p1", "p9"], ["p2", "p1"], true), ["p9", "p2", "p1"], "part in: the whole group joins");
  assert.deepEqual(selectionAfterGroup(["p1", "p9", "p2"], ["p1", "p2"], true), ["p9"], "all in: the group leaves");
});

test("copy and paste: the copies pasted moved by the offset, new ids, unpinned; a group copied whole is a new group", () => {
  let document = withCopies(4);
  const [a, b, c] = document.placements.map((placement) => placement.id);
  document = grouped(document, [present(a), present(b)]).document;
  document = withPlacement(document, { assetKey: CUSTOM_RAIN_KEY, label: "Custom rain", position: [0, 5, 0], rotation: [0, 0, 0], scale: [6, 4, 6] });
  const rain = present(document.placements[4]).id;
  const clipboard = copiedPlacements(document, [present(a), present(b), present(c), rain]);
  const { document: pasted, ids } = withPastedPlacements(document, clipboard, [100, 2, 0]);
  assert.equal(ids.length, 4);
  assert.equal(pasted.placements.length, 9);
  const copies = ids.map((id) => elementWithId(pasted, id));
  assert.deepEqual(copies.map((copy) => copy.position), [[100, 2, 0], [110, 2, 0], [120, 2, 0], [100, 7, 0]]);
  assert.ok(copies.every((copy) => !copy.pinned && !document.placements.some((old) => old.id === copy.id)));
  // The copy of the whole group is a new group with the two copies. The first group does not change.
  const newGroup = present(copies[0]).group;
  assert.ok(newGroup !== undefined && newGroup !== "Group001");
  assert.deepEqual(groupMembers(pasted, newGroup), [ids[0], ids[1]]);
  assert.deepEqual(groupMembers(pasted, "Group001"), [a, b]);
  assert.equal(present(copies[2]).group, undefined);
  assert.equal(present(copies[3]).assetKey, CUSTOM_RAIN_KEY);
  // Pasting twice makes two groups.
  const again = withPastedPlacements(pasted, clipboard, [200, 0, 0]);
  const third = elementWithId(again.document, again.ids[0]).group;
  assert.ok(third !== undefined && third !== newGroup && groupMembers(again.document, third).length === 2);
});

test("copy and paste: one copy of a group pasted alone is no group; a RecycleVoxel pair's box B moves with it; floor boxes stay out", () => {
  let document = withCopies(3);
  const [a, b] = document.placements.map((placement) => placement.id);
  document = grouped(document, [present(a), present(b)]).document;
  document = withPlacement(document, newRecyclePair([0, 0, 0]));
  const pair = present(document.placements[3]);
  const alone = withPastedPlacements(document, copiedPlacements(document, [present(a)]), [0, 0, 50]);
  assert.equal(elementWithId(alone.document, alone.ids[0]).group, undefined);
  const recycled = withPastedPlacements(document, copiedPlacements(document, [pair.id]), [0, 0, 50]);
  const copy = elementWithId(recycled.document, recycled.ids[0]);
  assert.deepEqual(copy.target?.position, [present(pair.target).position[0], present(pair.target).position[1], present(pair.target).position[2] + 50]);
  const fresh = newSublayer();
  const fixed = fresh.placements.filter((placement) =>
    placement.assetKey.startsWith("builtin:Floor") ||
      placement.assetKey === "builtin:IntroCamera" ||
      placement.assetKey === "builtin:ReturnCamera" ||
      placement.assetKey === "builtin:MapBorder" ||
      placement.assetKey === "builtin:Landing");
  assert.ok(fixed.length > 0);
  assert.deepEqual(copiedPlacements(fresh, fixed.map((placement) => placement.id)), []);
});

test("Rename: a group takes any name of its own, kept in the session, and an element its own", () => {
  const made = grouped(withCopies(4), ["p1", "p2"]);
  const renamed = withGroupRenamed(made.document, made.name, "Snowmen near the fisher");
  assert.deepEqual(groupNames(renamed), ["Snowmen near the fisher"]);
  assert.deepEqual(groupMembers(renamed, "Snowmen near the fisher"), ["p1", "p2"]);
  // The sublayer gets its boxes when it is read. They are in their group.
  assert.deepEqual(groupNames(readModDocument(asSaved(renamed), "mod")), ["Snowmen near the fisher", "World limit"]);
  assert.equal(grouped(renamed, ["p3", "p4"]).name, "Group001", "a new group keeps its automatic name");
  assert.equal(withGroupRenamed(renamed, "Group009", "Other"), renamed, "no such group: nothing changes");
  assert.equal(withPlacementRenamed(renamed, "p3", "Tall pine").placements[2]?.label, "Tall pine");
  assert.equal(elementName("  Tall \t pine "), "Tall pine");
  assert.equal(elementName("   "), null);
  assert.equal(elementName("x".repeat(61)), null);
  const bad = withJsonAt(asSaved(renamed), ["placements", 0, "group"], "x".repeat(61));
  assert.throws(() => readModDocument(bad, "mod"), /group's name/);
});

test("Add to group: only the elements named join it, and the group they leave ends when one is left", () => {
  const first = grouped(withCopies(6), ["p1", "p2"]);
  const second = grouped(first.document, ["p3", "p4"]);
  const joined = withAddedToGroup(second.document, ["p2", "p5"], "Group002");
  assert.deepEqual(groupMembers(joined, "Group002"), ["p2", "p3", "p4", "p5"]);
  assert.deepEqual(groupNames(joined), ["Group002"]);
  assert.equal(joined.placements[0]?.group, undefined, "p1 is alone again");
  assert.equal(withAddedToGroup(joined, ["p6"], "Group009"), joined, "no such group: nothing changes");
});
