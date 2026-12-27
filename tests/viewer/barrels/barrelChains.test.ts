/** Barrels that shoot into others, or to an element of the mod. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseJson } from "../../../core/formats/json.ts";
import { withBarrelChanged } from "../../../editor/viewer/aiActions/changeBarrel.ts";
import { withBarrel, withBarrelPartMoved, withBarrelToElement } from "../../../editor/viewer/blocks/barrel/barrelBlock.ts";
import { lastOfChainFirst, nextBarrels, withBarrelsFollowing } from "../../../editor/viewer/blocks/barrel/barrelChains.ts";
import { withTarget } from "../../../editor/viewer/blocks/barrel/barrelShot.ts";
import { canLandOn, topOfBlock } from "../../../editor/viewer/blocks/barrel/barrelTargets.ts";
import { withPlacementTransformed, withTidiedPlacements } from "../../../editor/viewer/document/movePlacements.ts";
import { withPastedPlacements } from "../../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { withoutPlacements } from "../../../editor/viewer/document/removePlacements.ts";
import { asSaved } from "../../support/asSaved.ts";
import { shootingInto, shotOfBarrel, withBarrels } from "../../support/barrelMods.ts";
import { savedWith } from "../../support/jsonQuery.ts";
import { elementWithId, lastElement } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

test("a Barrel that shoots into another lands on it, wherever it goes, and faces it; a landing put by hand is a place again", () => {
  const { document, ids: [a = "", b = ""] } = withBarrels(2);
  const chained = shootingInto(document, a, b);
  assert.deepEqual(shotOfBarrel(chained, a).landing, [20, 10, 0]);
  assert.equal(elementWithId(chained, a).rotation[1], 90);
  assert.equal(withTidiedPlacements(chained), chained, "nothing to change: the same document (the history compares them)");
  const moved = withTidiedPlacements(withPlacementTransformed(chained, b, { position: [0, 30, 40] }));
  assert.deepEqual([shotOfBarrel(moved, a).landing, elementWithId(moved, a).rotation[1]], [[0, 30, 40], 0]);
  const byHand = withBarrelPartMoved(moved, a, "landing", [5, 5, 5]);
  assert.deepEqual([shotOfBarrel(byHand, a).landing, shotOfBarrel(byHand, a).to], [[5, 5, 5], undefined]);
  // The barrel that it shot into is deleted. It now lands DK at a place, where this barrel was.
  const alone = withTidiedPlacements(withoutPlacements(moved, [b]));
  assert.deepEqual([shotOfBarrel(alone, a).landing, shotOfBarrel(alone, a).to], [[0, 30, 40], undefined]);
  // The chain is kept in the session. A chain that comes back to its start is broken when the session opens.
  assert.deepEqual(shotOfBarrel(readModDocument(asSaved(chained), "test"), a), shotOfBarrel(chained, a));
  const loop = withBarrel(chained, b, withTarget(shotOfBarrel(chained, b), { kind: "barrel", id: a }));
  const opened = withBarrelsFollowing(loop);
  assert.deepEqual([shotOfBarrel(opened, a).to, shotOfBarrel(opened, b).to], [undefined, { kind: "barrel", id: a }]);
  const unknownTarget = JSON.stringify(chained).replace('"kind":"barrel"', '"kind":"rail"');
  assert.throws(() => readModDocument(parseJson(unknownTarget), "test"), /to\.kind/);
});

test("the barrels offered for a chain are the others, but those that would come back; the last of a chain is made first", () => {
  const { document, ids: [a = "", b = "", c = ""] } = withBarrels(3);
  const chain = shootingInto(shootingInto(document, a, b), b, c);
  assert.deepEqual(nextBarrels(chain, a).map(({ id }) => id), [b, c]);
  assert.deepEqual(nextBarrels(chain, c).map(({ id }) => id), [], "a and b both come to c");
  assert.deepEqual(lastOfChainFirst(chain.placements).map(({ id }) => id), [c, b, a]);
  assert.throws(() => withBarrelChanged(chain, c, { shootTo: a }), /come back/);
});

test("a base only starts a chain, and always waits for the player: no barrel shoots into it, it never shoots by itself", () => {
  const { document, ids: [a = "", b = ""] } = withBarrels(2);
  const chained = withBarrelChanged(shootingInto(document, a, b), b, { shootsByItself: true });
  const onBase = withTidiedPlacements(withBarrelChanged(chained, b, { alone: false }));
  assert.deepEqual([shotOfBarrel(onBase, b).itself, shotOfBarrel(onBase, a).to, shotOfBarrel(onBase, a).landing], [undefined, undefined, [20, 10, 0]]);
  assert.deepEqual(nextBarrels(onBase, a), []);
  assert.throws(() => withBarrelChanged(onBase, a, { shootTo: b }), /has a base/);
  assert.throws(() => withBarrelChanged(onBase, b, { shootsByItself: true }), /always waits/);
  assert.equal(shotOfBarrel(withBarrelChanged(onBase, b, { alone: true, shootsByItself: true }), b).itself, true);
  // A barrel on a base shoots into one without a base. They stay linked when the second one is high enough to be
  // aimed at.
  assert.throws(() => withBarrelChanged(onBase, b, { shootTo: a }), /too low/);
  assert.deepEqual(nextBarrels(onBase, b), []);
  const above = withPlacementTransformed(onBase, a, { position: [0, 60, 0] });
  assert.deepEqual(nextBarrels(above, b).map(({ id }) => id), [a]);
  assert.deepEqual(shotOfBarrel(withTidiedPlacements(withBarrelChanged(above, b, { shootTo: a })), b), {
    ...shotOfBarrel(onBase, b),
    to: { kind: "barrel", id: a },
    landing: [0, 60, 0],
  });
  // A session of before, where a barrel on a base shoots by itself. It now waits for the player.
  const saved = savedWith(onBase, b, ["barrel", "itself"], true);
  assert.equal(shotOfBarrel(readModDocument(saved, "test"), b).itself, undefined);
});

test("a chain pasted shoots into its own copies; a Barrel pasted without the next one, to the place beside it", () => {
  const { document, ids: [a = "", b = ""] } = withBarrels(2);
  const chained = shootingInto(document, a, b);
  const both = withPastedPlacements(chained, [elementWithId(chained, a), elementWithId(chained, b)], [0, 0, 100]);
  assert.deepEqual(shotOfBarrel(both.document, present(both.ids[0])).to, { kind: "barrel", id: both.ids[1] });
  assert.deepEqual(shotOfBarrel(both.document, present(both.ids[0])).landing, [20, 10, 100]);
  assert.equal(withTidiedPlacements(both.document), both.document);
  const one = withPastedPlacements(chained, [elementWithId(chained, a)], [0, 0, 100]);
  assert.deepEqual([shotOfBarrel(one.document, present(one.ids[0])).to, shotOfBarrel(one.document, present(one.ids[0])).landing], [undefined, [20, 10, 100]]);
});

test("a Barrel that shoots to an element lands on the same point of it when it is moved, turned or stretched", () => {
  const { document, ids: [a = ""] } = withBarrels(1);
  const built = withPlacement(document, {
    assetKey: "builtin:VoxelSolid",
    label: "Island",
    position: [50, 0, 0],
    rotation: [0, 0, 0],
    scale: [2, 0.4, 2],
    solid: { form: "cube", effect: "write", material: "Rock_Type_00" },
  });
  const island = elementWithId(built, lastElement(built).id);
  assert.ok(canLandOn(island) && !canLandOn(elementWithId(built, a)));
  const top = present(topOfBlock(built, island));
  assert.ok(Math.abs(top[1] - 2) < 0.06, `a block 4 m high, its middle at 0: ${top[1]}`);
  assert.deepEqual([top[0], top[2]], [50, 0]);
  const aimed = withTidiedPlacements(withBarrelToElement(built, a, island, [55, 2, 0]));
  assert.deepEqual(shotOfBarrel(aimed, a).landing, [55, 2, 0]);
  const moved = withTidiedPlacements(withPlacementTransformed(aimed, island.id, { position: [0, 20, 0], rotation: [0, 90, 0], scale: [4, 0.4, 2] }));
  // The place is 5 m along the axis +X of the block. The block is now twice as long, and turned by a quarter around
  // the vertical.
  assert.deepEqual(shotOfBarrel(moved, a).landing, [0, 22, -10]);
  // Without the window, the AI knows the top of a block. It must give a landing for an element of the game.
  const chosen = withBarrelChanged(built, a, { shootTo: island.id }, (element) => topOfBlock(built, element));
  assert.deepEqual([shotOfBarrel(chosen, a).to?.id, shotOfBarrel(chosen, a).landing], [island.id, top]);
  const tree = withPlacement(built, { assetKey: "captured-tree", label: "Tree", position: [0, 0, 9], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const treeId = lastElement(tree).id;
  assert.throws(() => withBarrelChanged(tree, a, { shootTo: treeId }), /Give landing too/);
  assert.deepEqual(shotOfBarrel(withBarrelChanged(tree, a, { shootTo: treeId, landing: [0, 6, 9] }), a).landing, [0, 6, 9]);
  assert.equal(shotOfBarrel(withBarrelChanged(chosen, a, { shootTo: null }), a).to, undefined);
  assert.equal(shotOfBarrel(withBarrelChanged(chosen, a, { fast: true }), a).to?.id, island.id, "it stays when not given");
});
