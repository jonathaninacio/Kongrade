/** One Barrel in Create: its place, its turn, its reach and its shot. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { allowedChanges } from "../../../editor/viewer/aiActions/allowedChanges.ts";
import { withBarrelChanged } from "../../../editor/viewer/aiActions/changeBarrel.ts";
import { modView } from "../../../editor/viewer/aiActions/describe/modView.ts";
import { BARREL_KEY, facingOf, isBarrel, newBarrel, withBarrelPartMoved } from "../../../editor/viewer/blocks/barrel/barrelBlock.ts";
import { BARREL_ABOVE_BASE, barrelReach, BASE_LEAN_LIMIT, flightOf } from "../../../editor/viewer/blocks/barrel/barrelFlight.ts";
import { barrelOf, LANDING_AHEAD, withAlone } from "../../../editor/viewer/blocks/barrel/barrelShot.ts";
import { readBarrel } from "../../../editor/viewer/blocks/barrel/readBarrel.ts";
import { ARC_TOP_ALONG, gameShotOf, isCurvedShot, shotLength, shotPoints, shotTop } from "../../../editor/viewer/blocks/barrel/shotLine.ts";
import { BUILT_IN_CARDS } from "../../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../../editor/viewer/catalogue/placeCard.ts";
import type { ModPlacement } from "../../../editor/viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../../editor/viewer/document/movePlacements.ts";
import { newGameLayer } from "../../../editor/viewer/document/newMod.ts";
import { withPastedPlacements } from "../../../editor/viewer/document/pastePlacements.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { withRoundedNumbers } from "../../../editor/viewer/document/roundedNumbers.ts";
import { isNamed } from "../../../editor/viewer/lists/elementOrder.ts";
import { asSaved } from "../../support/asSaved.ts";
import { withOneBarrel } from "../../support/barrelMods.ts";
import { elementWithId, lastElement } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

test("a new Barrel lands 30 m in front of it, faces it, with the Lagoon's arc and no camera", () => {
  const barrel = newBarrel([10, 2, -4]);
  assert.ok(isBarrel(barrel));
  assert.equal(barrel.assetKey, BARREL_KEY);
  const shot = barrelOf(barrel);
  assert.deepEqual(shot.landing, [10, 2, -4 + LANDING_AHEAD]);
  assert.deepEqual([shot.arcHeight, shot.fast, shot.straight], [5, false, false]);
  assert.deepEqual(barrel.rotation, [0, 0, 0]);
  assert.deepEqual(barrel.scale, [1, 1, 1]);
  // Its card belongs to the editor, and comes after the one of the return cannon. The barrel is placed where the card
  // is dropped.
  const keys = BUILT_IN_CARDS.map((card) => card.key);
  assert.equal(keys.indexOf(BARREL_KEY), keys.indexOf("builtin:ReturnCannon") + 1);
  const card = present(BUILT_IN_CARDS.find((candidate) => candidate.key === BARREL_KEY));
  const placed = placedCard(newGameLayer("RaceLevelStage", 1, null), card, "Barrel", [1, 2, 3]);
  assert.ok(typeof placed !== "string", "placed");
  assert.deepEqual(barrelOf(lastElement(placed)).landing, [1, 2, 3 + LANDING_AHEAD]);
  // Each new barrel has a name of its own, so that the list of targets can name it. It still counts as an element
  // that nobody named.
  const twice = placedCard(placed, card, "Barrel", [9, 2, 3]);
  assert.ok(typeof twice !== "string", "placed");
  assert.deepEqual(twice.placements.map(({ label }) => label), ["Barrel 1", "Barrel 2"]);
  assert.equal(isNamed(twice, () => undefined, present(twice.placements[1])), false);
});

test("a Barrel faces its landing: 0° along +Z, 90° along +X, and keeps its turn when the landing is straight above", () => {
  assert.equal(facingOf([0, 0, 0], [0, 5, 10], 33), 0);
  assert.equal(facingOf([0, 0, 0], [10, 0, 0], 33), 90);
  assert.equal(facingOf([0, 0, 0], [0, 0, -10], 33), 180);
  assert.equal(facingOf([0, 0, 0], [-10, 0, 0], 33), 270);
  assert.equal(facingOf([0, 0, 0], [0, 40, 0], 33), 33, "straight up: its turn stays");
});

test("moving a Barrel leaves its landing; moving its landing turns it; a turn or a stretch asked for is not taken", () => {
  const { document, barrel } = withOneBarrel([0, 0, 0], [20, 0, 0]);
  assert.equal(barrel.rotation[1], 90);
  const moved = withBarrelPartMoved(document, barrel.id, "barrel", [20, 0, -20]);
  const after = elementWithId(moved, barrel.id);
  assert.deepEqual(barrelOf(after).landing, [20, 0, 0], "the landing stays");
  assert.equal(after.rotation[1], 0, "it now faces +Z, toward its landing");
  const turned = present(withPlacementTransformed(document, barrel.id, { rotation: [10, 45, 0], scale: [3, 3, 3] }).placements.find(
    (placement) => placement.id === barrel.id,
  ));
  assert.deepEqual(turned.rotation, [0, 90, 0]);
  assert.deepEqual(turned.scale, [1, 1, 1]);
  assert.deepEqual(allowedChanges(barrel), { move: true, rotate: "no", scale: false, delete: true });
});

test("a Barrel's reach: its distance along the ground, and how much higher its landing is", () => {
  const alone = (barrel: ModPlacement): ModPlacement => ({ ...barrel, barrel: withAlone(barrelOf(barrel), true) });
  const { barrel } = withOneBarrel([0, 10, 0], [30, 14, 40]);
  assert.deepEqual(barrelReach(alone(barrel)), { distance: 50, rise: 4 });
  const { barrel: lower } = withOneBarrel([0, 10, 0], [0, 4, 3]);
  assert.deepEqual(barrelReach(alone(lower)), { distance: 3, rise: -6 });
  // A barrel on a base shoots as far as it does in the game. A landing that is too low goes up.
  assert.deepEqual([barrelReach(barrel).distance, Math.round(barrelReach(barrel).rise * 1000)], [50, 57680]);
});

test("a Barrel with its base leans at its landing and shoots straight, 45° from straight up at most: a lower landing is raised", () => {
  const near = (value: number, expected: number): void => assert.ok(Math.abs(value - expected) < 0.01, `${value}, not ${expected}`);
  // The landing is on a tower 22 m away and 42.5 m up.
  const { barrel: tower } = withOneBarrel([0, 0, 0], [22, 42.5, 0]);
  const flight = flightOf(tower);
  assert.deepEqual([flight.from, flight.landing, flight.straight], [[0, BARREL_ABOVE_BASE, 0], [22, 42.5, 0], true]);
  near(flight.lean, 32.29);
  assert.deepEqual(gameShotOf(flight), { arcHeight: 5, direct: true });
  // A straight shot does not use its arc. A long shot is then the direct one of the game.
  const { barrel: high } = withOneBarrel([0, 0, 0], [80, 120, 0]);
  assert.deepEqual(gameShotOf(flightOf(high)), { arcHeight: 5, direct: true });
  // A landing on the ground is raised, because this barrel leans 45° at most. The choice of the user is kept for the
  // barrel alone.
  const { document, barrel: low } = withOneBarrel([0, 0, 0], [30, 0, 40]);
  assert.deepEqual(flightOf(low).landing, [30, BARREL_ABOVE_BASE + 50, 40]);
  near(flightOf(low).lean, BASE_LEAN_LIMIT);
  const alone = lastElement(withBarrelChanged(document, low.id, { alone: true }));
  assert.deepEqual([flightOf(alone).from, flightOf(alone).landing, flightOf(alone).lean], [[0, 0, 0], [30, 0, 40], 0]);
  // The landing is just above the barrel, and too near. It goes up until the barrel can aim at it.
  const { barrel: under } = withOneBarrel([0, 0, 0], [0, 6, 0]);
  assert.deepEqual([flightOf(under).landing, flightOf(under).lean], [[0, BARREL_ABOVE_BASE + 5, 0], 0]);
});

test("a Barrel's shot starts at it, ends at its landing, and tops out its arc height above the higher end", () => {
  const shot = { landing: [40, 10, 0] as const, arcHeight: 8, straight: false };
  const points = shotPoints([0, 0, 0], shot, 200);
  assert.deepEqual(points[0], [0, 0, 0]);
  const last = present(points.at(-1));
  assert.ok(Math.abs(last[0] - 40) < 1e-9 && Math.abs(last[1] - 10) < 1e-9 && Math.abs(last[2]) < 1e-9);
  const highest = Math.max(...points.map((point) => point[1]));
  assert.ok(Math.abs(highest - 18) < 0.05, `the arc's top is 18 m (here ${highest})`);
  assert.ok(Math.abs(shotTop([0, 0, 0], shot)[1] - 18) < 1e-9);
  // The arc is the one of the game. It climbs almost until it is over the landing, then a straight line goes down to
  // it.
  const top = points.findIndex((point) => point[1] === highest);
  assert.ok(Math.abs(present(points[top])[0] - 40 * ARC_TOP_ALONG) < 1e-9, `the top is over ${present(points[top])[0]} m of 40`);
  assert.deepEqual(shotTop([0, 0, 0], shot).map((value) => Math.round(value * 1e6)), present(points[top]).map((value) => Math.round(value * 1e6)));
  assert.ok(points.slice(1, top + 1).every((point, index) => point[1] > present(points[index])[1]), "up to its top");
  const slopes = points.slice(top + 1).map((point, index) => (point[1] - present(points[top + index])[1]) / (point[0] - present(points[top + index])[0]));
  assert.ok(slopes.length > 5 && slopes.every((slope) => Math.abs(slope - present(slopes[0])) < 1e-6 && slope < 0), "a straight line down");
  // When the landing is farther below than the arc is high, DK goes straight to it.
  for (const arcHeight of [5, 40]) {
    const low = { landing: [250, -63, 0] as const, arcHeight, straight: false };
    const line = shotPoints([0, 0, 0], low, 10);
    assert.ok(line.every((point, index) => Math.abs(point[0] - 25 * index) < 1e-9 && Math.abs(point[1] + 6.3 * index) < 1e-9));
    assert.deepEqual(shotTop([0, 0, 0], low), [125, -31.5, 0]);
  }
  assert.ok(
    shotPoints([0, 0, 0], { landing: [250, -30, 0], arcHeight: 40, straight: false }, 10).some((point) => point[1] > 39),
    "a little below: still its arc",
  );
  // A straight shot is a line, so its middle is halfway.
  const line = shotPoints([0, 0, 0], { ...shot, landing: [30, 10, 0], straight: true }, 2);
  assert.deepEqual(line[1], [15, 5, 0]);
});

test("a straight shot is the game's direct one, however far", () => {
  const straight = (landing: Vector3) => ({ landing, arcHeight: 200, straight: true });
  assert.deepEqual(gameShotOf(straight([400, -60, 150])), { arcHeight: 5, direct: true });
  assert.deepEqual(gameShotOf({ landing: [200, 0, 0], arcHeight: 40, straight: false }), { arcHeight: 40, direct: false });
  // It is drawn as a line, as DK flies in the game.
  assert.deepEqual(shotTop([0, 0, 0], straight([400, 30, 0])), [200, 15, 0]);
});

test("a shot is coloured by what DK does: a curve, or straight (also to a landing far below its arc)", () => {
  const curved = (landing: Vector3, straight: boolean): boolean => isCurvedShot([0, 0, 0], { landing, arcHeight: 20, straight });
  assert.deepEqual(
    [curved([100, 0, 0], false), curved([100, 0, 0], true), curved([300, 0, 0], true), curved([100, -30, 0], false)],
    [true, false, false, false],
  );
});

test("a Barrel's landing is kept in the session, rounded, and pasted with it", () => {
  const { document, barrel } = withOneBarrel([0, 0, 0], [12.3456789, 1, 2]);
  const rounded = elementWithId(withRoundedNumbers(document), barrel.id);
  assert.deepEqual(barrelOf(rounded).landing, [12.346, 1, 2]);
  const read = elementWithId(readModDocument(asSaved(document), "test"), barrel.id);
  assert.deepEqual(read.barrel, barrel.barrel);
  assert.throws(() => readModDocument(
    asSaved({ ...document, placements: [{ ...barrel, barrel: { ...barrel.barrel, arcHeight: "high" } }] }),
    "test",
  ));
  const pasted = withPastedPlacements(document, [barrel], [5, 0, 5]);
  const copy = elementWithId(pasted.document, pasted.ids[0]);
  assert.deepEqual(copy.position, [5, 0, 5]);
  assert.deepEqual(barrelOf(copy).landing, [12.3456789 + 5, 1, 7]);
});

test("the AI changes a Barrel as its Properties do, with the same limits, and reads its distance", () => {
  const { document: onBase, barrel } = withOneBarrel([0, 0, 0], [0, 0, 30]);
  // A barrel on its base has no arc. The Properties show how it leans and where DK really lands.
  for (const refused of [{ arcHeight: 20 }, { straight: false }]) {
    assert.throws(() => withBarrelChanged(onBase, barrel.id, refused), /always shoots in a straight line/);
  }
  const leaning = modView(withBarrelChanged(onBase, barrel.id, { landing: [0, 47.68, 40] }));
  assert.deepEqual(leaning.elements.find((element) => element.id === barrel.id)?.barrel, {
    landing: [0, 47.68, 40], leans: 45, fast: false, shootTo: null, shootsByItself: false, distance: 40, rise: 47.68,
  });
  const document = withBarrelChanged(onBase, barrel.id, { alone: true });
  const changed = withBarrelChanged(document, barrel.id, { landing: [30, 0, 0], arcHeight: 20, fast: true });
  const after = elementWithId(changed, barrel.id);
  assert.deepEqual(barrelOf(after), { landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true });
  // For a time, a barrel could ask for the cameras of the game. A session of this time opens without them.
  assert.deepEqual(readBarrel({ landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true, cameras: true }, "barrel"), barrelOf(after));
  assert.equal(after.rotation[1], 90, "it faces its new landing");
  assert.throws(() => withBarrelChanged(document, barrel.id, { arcHeight: 500 }), /arcHeight/);
  assert.throws(() => withBarrelChanged(document, barrel.id, { fast: "yes" }), /fast/);
  const view = modView(changed);
  assert.deepEqual(
    view.elements.find((element) => element.id === barrel.id)?.barrel,
    { landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true, shootTo: null, shootsByItself: false, distance: 30, rise: 0 },
  );
  // An element that is not a barrel is refused.
  const other = withPlacement(document, { assetKey: "builtin:Region", label: "Place", position: [0, 0, 0], rotation: [0, 0, 0], scale: [10, 10, 10] });
  assert.throws(() => withBarrelChanged(other, lastElement(other).id, { fast: true }), /not a Barrel/);
});

test("a shot's tag: how far along the ground, or how high when it goes straight up", () => {
  assert.equal(shotLength([0, 0, 0], [30, 12, 40]), 50);
  assert.equal(shotLength([0, -158, 4], [0, -65, 4]), 93);
});
