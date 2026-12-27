/** The pictures that an AI asks of a mod: what they show, and from where. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { answerParts } from "../../editor/ai/mcpAnswer.ts";
import { withCardPlaced } from "../../editor/viewer/aiActions/elementList.ts";
import { askedPlace } from "../../editor/viewer/aiActions/goTo.ts";
import { withElementsGrouped } from "../../editor/viewer/aiActions/groups.ts";
import { askedLook, framingDistance, LOOK_DISTANCES, lookFrom, MOST_LOOKS } from "../../editor/viewer/aiActions/look.ts";
import { BUILT_IN_CARDS, SOLID_CARDS } from "../../editor/viewer/catalogue/blockCards.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { lastElement } from "../support/modElements.ts";

function modWithTwoBlocks(): { document: ModDocument; ids: string[]; first: string } {
  let document: ModDocument = newSublayer();
  const ids = [0, 10].map((x) => {
    const placed = withCardPlaced(document, [...BUILT_IN_CARDS, ...SOLID_CARDS], "builtin:VoxelSolid/write", [x, 0, 0]);
    document = placed.document;
    return lastElement(document).id;
  });
  return { document, ids, first: ids[0] ?? "" };
}

test("look_at takes elements, a group or a point, one of the three", () => {
  const { document, ids, first } = modWithTwoBlocks();
  const grouped = withElementsGrouped(document, ids);
  assert.deepEqual(askedLook(grouped.document, { group: grouped.name }).ids, ids);
  assert.deepEqual(askedLook(document, { ids: [first] }), { of: first, ids: [first], at: null, turns: [0], height: 20, distance: null, moveView: false });
  assert.deepEqual(askedLook(document, { at: [1, 2, 3], turns: [0, 90], height: -10, distance: 40, moveView: true }), {
    of: "1, 2, 3",
    ids: [],
    at: [1, 2, 3],
    turns: [0, 90],
    height: -10,
    distance: 40,
    moveView: true,
  });
  for (const wrong of [{}, { ids, at: [0, 0, 0] }, { ids: ["nothing"] }, { group: "nothing" }, { at: [0, 0] }]) {
    assert.throws(() => askedLook(document, wrong));
  }
});

test("a look's numbers stay within what a view can show", () => {
  const { document } = modWithTwoBlocks();
  const at = [0, 0, 0];
  for (const wrong of [
    { turns: [] },
    { turns: Array(MOST_LOOKS + 1).fill(0) },
    { turns: ["0"] },
    { height: 90 },
    { distance: 0 },
    { distance: Number.NaN },
    { moveView: "yes" },
  ]) {
    assert.throws(() => askedLook(document, { at, ...wrong }));
  }
});

test("a picture is taken from the side asked, at the distance asked", () => {
  const near = (from: readonly number[], expected: readonly number[]): void => from.forEach((value, axis) => assert.ok(
    Math.abs(value - (expected[axis] ?? 0)) < 1e-9,
    `${from.join()} is not ${expected.join()}`,
  ));
  near(lookFrom([1, 2, 3], 0, 0, 10), [1, 2, 13]);
  near(lookFrom([1, 2, 3], 90, 0, 10), [11, 2, 3]);
  near(lookFrom([0, 0, 0], 180, 30, 10), [0, 5, -10 * Math.cos(Math.PI / 6)]);
  assert.ok(framingDistance(10, 45) > 26 && framingDistance(10, 45) < 30);
  assert.equal(framingDistance(0, 45), LOOK_DISTANCES[0]);
});

test("go_to takes an environment of the menu, a mode, or both", () => {
  assert.deepEqual(askedPlace({ environment: "create" }), { environment: "create", mode: null, render: null });
  assert.deepEqual(askedPlace({ environment: "view", mode: "area" }), { environment: "view", mode: "area", render: null });
  assert.deepEqual(askedPlace({ mode: "source" }), { environment: null, mode: "source", render: null });
  assert.deepEqual(askedPlace({ render: false }), { environment: null, mode: null, render: false });
  for (const wrong of [{}, { environment: "patcher" }, { mode: "game" }, { render: "yes" }]) {
    assert.throws(() => askedPlace(wrong));
  }
});

test("a look's picture says from where it is seen", () => {
  const [name, image] = answerParts({ pictures: [{ of: "p1", name: "Turn 0", image: "data:image/webp;base64,AAAA", seen: "from 0, 0, 10, 10 m away" }] });
  assert.deepEqual(name, { type: "text", text: "Turn 0 (p1), from 0, 0, 10, 10 m away:" });
  assert.deepEqual(image, { type: "image", data: "AAAA", mimeType: "image/webp" });
});
