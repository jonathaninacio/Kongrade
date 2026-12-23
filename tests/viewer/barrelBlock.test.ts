/**
 * The Barrel (editor/viewer/barrelBlock.ts): a copy of the game's cannon that shoots DK to a landing its author places.
 * It always faces its landing and is never stretched; its landing moves with it when pasted or dragged in a group, stays
 * when the barrel alone moves; its shot is drawn as an arc whose top is its arc height above the higher end; the AI
 * changes it as the Properties do; the export makes it a copy of the Lagoon's cannon (core/bnzon/cannonRecipe.ts). One
 * with its base leans at its landing and shoots straight; one alone keeps its arc.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readBarrel,
  BARREL_ABOVE_BASE,
  BARREL_KEY,
  barrelOf,
  barrelReach,
  BASE_LEAN_LIMIT,
  facingOf,
  flightOf,
  isBarrel,
  LANDING_AHEAD,
  newBarrel,
  ARC_TOP_ALONG,
  gameShotOf,
  isCurvedShot,
  shotLength, shotPoints,
  shotTop,
  lastOfChainFirst,
  nextBarrels,
  withAlone,
  withBarrel,
  withBarrelPartMoved,
  withBarrelsFollowing,
  withBarrelToElement,
  withTarget,
  type BarrelShot,
} from "../../editor/viewer/barrelBlock.ts";
import {
  newGameLayer,
  newSublayer,
  readModDocument,
  withModInfo,
  withPastedPlacements,
  withPlacement,
  withPlacementTransformed,
  withoutPlacements,
  withRoundedNumbers,
  withTidiedPlacements,
  type ModDocument,
  type ModPlacement,
} from "../../editor/viewer/modDocument.ts";
import { BUILT_IN_CARDS, placedCard } from "../../editor/viewer/assetPlacing.ts";
import { allowedChanges, documentView, withBarrelChanged } from "../../editor/viewer/aiCommands.ts";
import { canLandOn, topOfBlock } from "../../editor/viewer/barrelTargets.ts";
import { modPatch } from "../../editor/viewer/modExport.ts";
import { CANNON_LANDING_LINK, CANNON_PRELOAD, CANNON_TARGET_LINK, LAGOON_CANNON, LONE_BARREL, LONE_BARREL_PRELOAD } from "../../core/bnzon/cannonRecipe.ts";
import { isNamed } from "../../editor/viewer/elementOrder.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Shots", layerCount: 1, sublayerNames: [] as string[], author: "Me", version: "1.0", description: "Barrels.", contact: "", website: null, releaseNotes: null };

/** A game layer holding one Barrel (with its base) at `at`, its landing at `landing`. */
function withOneBarrel(at: [number, number, number], landing: [number, number, number]): { document: ModDocument; barrel: ModPlacement } {
  const placed = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), newBarrel(at));
  const id = placed.placements.at(-1)!.id;
  const document = withBarrelPartMoved(placed, id, "landing", landing);
  return { document, barrel: document.placements.find((placement) => placement.id === id)! };
}

function operations(text: string): Record<string, unknown>[] {
  return (JSON.parse(text) as { operations: Record<string, unknown>[] }).operations;
}

test("a new Barrel lands 30 m in front of it, faces it, with the Lagoon's arc and no camera", () => {
  const barrel = newBarrel([10, 2, -4]);
  assert.ok(isBarrel(barrel));
  assert.equal(barrel.assetKey, BARREL_KEY);
  const shot = barrelOf(barrel);
  assert.deepEqual(shot.landing, [10, 2, -4 + LANDING_AHEAD]);
  assert.deepEqual([shot.arcHeight, shot.fast, shot.straight], [5, false, false]);
  assert.deepEqual(barrel.rotation, [0, 0, 0]);
  assert.deepEqual(barrel.scale, [1, 1, 1]);
  // Its card is a built-in one, after the return cannon, and places it where it is dropped.
  const keys = BUILT_IN_CARDS.map((card) => card.key);
  assert.equal(keys.indexOf(BARREL_KEY), keys.indexOf("builtin:ReturnCannon") + 1);
  const card = BUILT_IN_CARDS.find((candidate) => candidate.key === BARREL_KEY)!;
  const placed = placedCard(newGameLayer("RaceLevelStage", 1, null), card, "Barrel", [1, 2, 3]);
  assert.ok(typeof placed !== "string", "placed");
  assert.deepEqual(barrelOf(placed.placements.at(-1)!).landing, [1, 2, 3 + LANDING_AHEAD]);
  // Each new one has a name of its own ("Next barrel" lists them by name); it still counts as one nobody named.
  const twice = placedCard(placed, card, "Barrel", [9, 2, 3]);
  assert.ok(typeof twice !== "string", "placed");
  assert.deepEqual(twice.placements.map(({ label }) => label), ["Barrel 1", "Barrel 2"]);
  assert.equal(isNamed(twice, () => undefined, twice.placements[1]!), false);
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
  const after = moved.placements.find((placement) => placement.id === barrel.id)!;
  assert.deepEqual(barrelOf(after).landing, [20, 0, 0], "the landing stays");
  assert.equal(after.rotation[1], 0, "it now faces +Z, toward its landing");
  const turned = withPlacementTransformed(document, barrel.id, { rotation: [10, 45, 0], scale: [3, 3, 3] }).placements.find((placement) => placement.id === barrel.id)!;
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
  // With its base: as far as it really shoots, the landing raised (below).
  assert.deepEqual([barrelReach(barrel).distance, Math.round(barrelReach(barrel).rise * 1000)], [50, 57680]);
});

test("a Barrel with its base leans at its landing and shoots straight, 45° from straight up at most: a lower landing is raised", () => {
  const near = (value: number, expected: number): void => assert.ok(Math.abs(value - expected) < 0.01, `${value}, not ${expected}`);
  // The tower of the lot that worked in game (2026-12-23): 22 m away, 42.5 m up.
  const { barrel: tower } = withOneBarrel([0, 0, 0], [22, 42.5, 0]);
  const flight = flightOf(tower);
  assert.deepEqual([flight.from, flight.landing, flight.straight], [[0, BARREL_ABOVE_BASE, 0], [22, 42.5, 0], true]);
  near(flight.lean, 32.29);
  assert.deepEqual(gameShotOf(flight), { arcHeight: 5, direct: true });
  // Its arc is not used; a long shot is the game's direct one too.
  const { barrel: high } = withOneBarrel([0, 0, 0], [80, 120, 0]);
  assert.deepEqual(gameShotOf(flightOf(high)), { arcHeight: 5, direct: true });
  // On the ground: raised over its place, at the greatest lean; what was chosen is kept for the barrel alone.
  const { document, barrel: low } = withOneBarrel([0, 0, 0], [30, 0, 40]);
  assert.deepEqual(flightOf(low).landing, [30, BARREL_ABOVE_BASE + 50, 40]);
  near(flightOf(low).lean, BASE_LEAN_LIMIT);
  const alone = withBarrelChanged(document, low.id, { alone: true }).placements.at(-1)!;
  assert.deepEqual([flightOf(alone).from, flightOf(alone).landing, flightOf(alone).lean], [[0, 0, 0], [30, 0, 40], 0]);
  // Straight above, too near: high enough to shoot at.
  const { barrel: under } = withOneBarrel([0, 0, 0], [0, 6, 0]);
  assert.deepEqual([flightOf(under).landing, flightOf(under).lean], [[0, BARREL_ABOVE_BASE + 5, 0], 0]);
});

test("a Barrel's shot starts at it, ends at its landing, and tops out its arc height above the higher end", () => {
  const shot = { landing: [40, 10, 0] as [number, number, number], arcHeight: 8, straight: false };
  const points = shotPoints([0, 0, 0], shot, 200);
  assert.deepEqual(points[0], [0, 0, 0]);
  const last = points.at(-1)!;
  assert.ok(Math.abs(last[0] - 40) < 1e-9 && Math.abs(last[1] - 10) < 1e-9 && Math.abs(last[2]) < 1e-9);
  const highest = Math.max(...points.map((point) => point[1]));
  assert.ok(Math.abs(highest - 18) < 0.05, `the arc's top is 18 m (here ${highest})`);
  assert.ok(Math.abs(shotTop([0, 0, 0], shot)[1] - 18) < 1e-9);
  // As in game: it climbs all along, its top is almost over the landing, then a straight line goes down to it.
  const top = points.findIndex((point) => point[1] === highest);
  assert.ok(Math.abs(points[top]![0] - 40 * ARC_TOP_ALONG) < 1e-9, `the top is over ${points[top]![0]} m of 40`);
  assert.deepEqual(shotTop([0, 0, 0], shot).map((value) => Math.round(value * 1e6)), points[top]!.map((value) => Math.round(value * 1e6)));
  assert.ok(points.slice(1, top + 1).every((point, index) => point[1] > points[index]![1]), "up to its top");
  const slopes = points.slice(top + 1).map((point, index) => (point[1] - points[top + index]![1]) / (point[0] - points[top + index]![0]));
  assert.ok(slopes.length > 5 && slopes.every((slope) => Math.abs(slope - slopes[0]!) < 1e-6 && slope < 0), "a straight line down");
  // Its landing farther below than the arc is high: straight to it (seen in game, arcs of 5 and 40 m, 63 m down).
  for (const arcHeight of [5, 40]) {
    const low = { landing: [250, -63, 0] as [number, number, number], arcHeight, straight: false };
    const line = shotPoints([0, 0, 0], low, 10);
    assert.ok(line.every((point, index) => Math.abs(point[0] - 25 * index) < 1e-9 && Math.abs(point[1] + 6.3 * index) < 1e-9));
    assert.deepEqual(shotTop([0, 0, 0], low), [125, -31.5, 0]);
  }
  assert.ok(shotPoints([0, 0, 0], { landing: [250, -30, 0], arcHeight: 40, straight: false }, 10).some((point) => point[1] > 39), "a little below: still its arc");
  // Straight: a line, its middle halfway.
  const line = shotPoints([0, 0, 0], { ...shot, landing: [30, 10, 0], straight: true }, 2);
  assert.deepEqual(line[1], [15, 5, 0]);
});

test("a straight shot is the game's direct one, however far (in game on 2026-12-23: up to 300 m)", () => {
  const straight = (landing: [number, number, number]) => ({ landing, arcHeight: 200, straight: true });
  assert.deepEqual(gameShotOf(straight([400, -60, 150])), { arcHeight: 5, direct: true });
  assert.deepEqual(gameShotOf({ landing: [200, 0, 0], arcHeight: 40, straight: false }), { arcHeight: 40, direct: false });
  // Drawn as it is in game: a line.
  assert.deepEqual(shotTop([0, 0, 0], straight([400, 30, 0])), [200, 15, 0]);
});

test("a shot is coloured by what DK does: a curve, or straight (also to a landing far below its arc)", () => {
  const curved = (landing: [number, number, number], straight: boolean): boolean => isCurvedShot([0, 0, 0], { landing, arcHeight: 20, straight });
  assert.deepEqual([curved([100, 0, 0], false), curved([100, 0, 0], true), curved([300, 0, 0], true), curved([100, -30, 0], false)], [true, false, false, false]);
});

test("a Barrel's landing is kept in the session, rounded, and pasted with it", () => {
  const { document, barrel } = withOneBarrel([0, 0, 0], [12.3456789, 1, 2]);
  const rounded = withRoundedNumbers(document).placements.find((placement) => placement.id === barrel.id)!;
  assert.deepEqual(barrelOf(rounded).landing, [12.346, 1, 2]);
  const read = readModDocument(JSON.parse(JSON.stringify(document)), "test").placements.find((placement) => placement.id === barrel.id)!;
  assert.deepEqual(read.barrel, barrel.barrel);
  assert.throws(() => readModDocument(JSON.parse(JSON.stringify({ ...document, placements: [{ ...barrel, barrel: { ...barrel.barrel, arcHeight: "high" } }] })), "test"));
  const pasted = withPastedPlacements(document, [barrel], [5, 0, 5]);
  const copy = pasted.document.placements.find((placement) => placement.id === pasted.ids[0])!;
  assert.deepEqual(copy.position, [5, 0, 5]);
  assert.deepEqual(barrelOf(copy).landing, [12.3456789 + 5, 1, 7]);
});

test("the AI changes a Barrel as its Properties do, with the same limits, and reads its distance", () => {
  const { document: onBase, barrel } = withOneBarrel([0, 0, 0], [0, 0, 30]);
  // With its base: neither arc nor bent line; its lean and its real landing are read.
  for (const refused of [{ arcHeight: 20 }, { straight: false }]) {
    assert.throws(() => withBarrelChanged(onBase, barrel.id, refused), /leans at its landing/);
  }
  const leaning = documentView(withBarrelChanged(onBase, barrel.id, { landing: [0, 47.68, 40] })) as { elements: { id: string; barrel?: object }[] };
  assert.deepEqual(leaning.elements.find((element) => element.id === barrel.id)?.barrel, {
    landing: [0, 47.68, 40], leans: 45, fast: false, shootTo: null, shootsByItself: false, distance: 40, rise: 47.68,
  });
  const document = withBarrelChanged(onBase, barrel.id, { alone: true });
  const changed = withBarrelChanged(document, barrel.id, { landing: [30, 0, 0], arcHeight: 20, fast: true });
  const after = changed.placements.find((placement) => placement.id === barrel.id)!;
  assert.deepEqual(barrelOf(after), { landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true });
  // A session saved when the game's cameras could be asked for opens without them.
  assert.deepEqual(readBarrel({ landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true, cameras: true }, "barrel"), barrelOf(after));
  assert.equal(after.rotation[1], 90, "it faces its new landing");
  assert.throws(() => withBarrelChanged(document, barrel.id, { arcHeight: 500 }), /arcHeight/);
  assert.throws(() => withBarrelChanged(document, barrel.id, { fast: "yes" }), /fast/);
  const view = documentView(changed) as { elements: { id: string; barrel?: { distance: number; rise: number } }[] };
  assert.deepEqual(
    view.elements.find((element) => element.id === barrel.id)?.barrel,
    { landing: [30, 0, 0], arcHeight: 20, fast: true, straight: false, alone: true, shootTo: null, shootsByItself: false, distance: 30, rise: 0 },
  );
  // Not a Barrel: refused.
  const other = withPlacement(document, { assetKey: "builtin:Region", label: "Place", position: [0, 0, 0], rotation: [0, 0, 0], scale: [10, 10, 10] });
  assert.throws(() => withBarrelChanged(other, other.placements.at(-1)!.id, { fast: true }), /not a Barrel/);
});

test("a game layer's Barrel is exported as a copy of the Lagoon's cannon that leans at its landing, an offset, its shot's settings on its target", () => {
  const { document, barrel } = withOneBarrel([100, 20, 0], [140, 67.68, 0]);
  const made = operations(modPatch(document, () => undefined, VERSIONS).text);
  const cannon = made.find((operation) => operation["idSeed"] === `${barrel.id}/barrel/switch`);
  assert.ok(cannon !== undefined);
  assert.deepEqual([cannon["operation"], cannon["fromMap"], cannon["objectId"], cannon["toMap"]], ["copyObject", LAGOON_CANNON.map, LAGOON_CANNON.objectId, "RaceLevelStage"]);
  assert.deepEqual(cannon["moveTo"], { X: 100, Y: 20, Z: 0 });
  assert.deepEqual(cannon["linkedOffsets"], { [CANNON_LANDING_LINK]: { X: 40, Y: 47.68, Z: 0 } });
  const set = cannon["set"] as Record<string, unknown>;
  assert.deepEqual(set["Rotate.Y"], { $f32: 90 });
  // The barrel, not its base, leans; it keeps its pose (else the game stands it up again), and shoots straight.
  assert.deepEqual(["X", "Y", "Z"].map((axis) => set[`${CANNON_TARGET_LINK}.Rotate.${axis}`]), [{ $f32: 45 }, { $f32: 90 }, { $f32: 0 }]);
  assert.deepEqual(["IsKeepPose", "IsDirect"].map((field) => set[`${CANNON_TARGET_LINK}.${field}`]), [{ $bool: true }, { $bool: true }]);
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.ParabolaHeight`], { $f32: 5 });
  assert.deepEqual(["X", "Y", "Z"].map((axis) => set[`${CANNON_LANDING_LINK}.Rotate.${axis}`]), [{ $f32: 0 }, { $f32: 90 }, { $f32: 0 }], "DK lands facing the way of the shot (+X)");
  // The barrel alone, straight: the game's direct shot, far too.
  const shot = { ...barrelOf(barrel), landing: [400, 67.68, 0] as const, arcHeight: 12, straight: true, alone: true as const };
  const alone = operations(modPatch(withBarrel(document, barrel.id, shot), () => undefined, VERSIONS).text);
  const aloneSet = alone.find((operation) => operation["objectId"] === LONE_BARREL.objectId)?.["set"] as Record<string, unknown>;
  assert.deepEqual([aloneSet["ParabolaHeight"], aloneSet["IsDirect"], aloneSet["IsKeepPose"]], [{ $f32: 5 }, { $bool: true }, undefined]);
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.IsFast`], { $bool: false });
  assert.deepEqual(set[`${CANNON_TARGET_LINK}.IsUseCameraShoot`], { $bool: false });
  const ground = made.find((operation) => operation["idSeed"] === `${barrel.id}/barrel/keep-ground`);
  assert.deepEqual(ground?.["moveTo"], { X: 100, Y: 9.65, Z: 0 });
  const preload = made.find((operation) => operation["operation"] === "addPreloadEntries");
  for (const line of CANNON_PRELOAD) {
    assert.ok((preload?.["entries"] as string[]).includes(line));
  }
});

test("a Barrel alone is a copy of the game's barrel without a base, its back to its landing, slowing DK at the top (IsFukan) only when asked", () => {
  const { document, barrel } = withOneBarrel([100, 20, 0], [140, 30, 0]);
  const alone = withBarrelChanged(document, barrel.id, { alone: true, arcHeight: 12 });
  const shot = barrelOf(alone.placements.find((placement) => placement.id === barrel.id)!);
  assert.deepEqual([shot.alone, shot.arcHeight], [true, 12]);
  assert.equal("alone" in withAlone(shot, false), false, "with its base again");
  assert.throws(() => withBarrelChanged(document, barrel.id, { alone: "yes" }), /alone/);
  const read = readModDocument(JSON.parse(JSON.stringify(alone)), "test").placements.find((placement) => placement.id === barrel.id)!;
  assert.deepEqual(read.barrel, shot);
  const made = operations(modPatch(alone, () => undefined, VERSIONS).text);
  assert.ok(!made.some((operation) => operation["objectId"] === LAGOON_CANNON.objectId || operation["objectId"] === LAGOON_CANNON.keepGround), "no cannon, no ground of its base");
  const copy = made.find((operation) => operation["objectId"] === LONE_BARREL.objectId);
  assert.ok(copy !== undefined);
  assert.deepEqual([copy["fromMap"], copy["toMap"], copy["idSeed"]], [LONE_BARREL.map, "RaceLevelStage", `${barrel.id}/barrel-alone/barrel`]);
  assert.deepEqual(copy["moveTo"], { X: 100, Y: 20, Z: 0 });
  assert.deepEqual(copy["linkedOffsets"], { [LONE_BARREL.landingLink]: { X: 40, Y: 10, Z: 0 } });
  const set = copy["set"] as Record<string, unknown>;
  assert.deepEqual([set["Rotate.Y"], set["IsFukan"], set["ParabolaHeight"], set["IsDirect"]], [{ $f32: 270 }, { $bool: false }, { $f32: 12 }, { $bool: false }]);
  // DK lands facing the way of the shot (+X), as the game's: its model's own turn sent DK to the left at the end.
  assert.deepEqual(["X", "Y", "Z"].map((axis) => set[`${LONE_BARREL.landingLink}.Rotate.${axis}`]), [{ $f32: 0 }, { $f32: 90 }, { $f32: 0 }]);
  const lines = made.find((operation) => operation["operation"] === "addPreloadEntries")?.["entries"] as string[];
  assert.ok(LONE_BARREL_PRELOAD.every((line) => lines.includes(line)));
  const up = withBarrelPartMoved(alone, barrel.id, "landing", [100, 60, 0]);
  const upSet = operations(modPatch(up, () => undefined, VERSIONS).text).find((operation) => operation["objectId"] === LONE_BARREL.objectId)?.["set"] as Record<string, unknown>;
  assert.deepEqual(upSet["IsFukan"], { $bool: false });
  // "Slow in the air": asked for, saved, exported; on a barrel with its base too; taken off again.
  const slow = withBarrelChanged(up, barrel.id, { slow: true });
  const slowShot = barrelOf(readModDocument(JSON.parse(JSON.stringify(slow)), "test").placements.find((placement) => placement.id === barrel.id)!);
  assert.deepEqual([slowShot.slow, slowShot.alone], [true, true]);
  const fukan = (of: ModDocument, objectId: string, field: string): unknown =>
    (operations(modPatch(of, () => undefined, VERSIONS).text).find((operation) => operation["objectId"] === objectId)?.["set"] as Record<string, unknown>)[field];
  assert.deepEqual(fukan(slow, LONE_BARREL.objectId, "IsFukan"), { $bool: true });
  assert.deepEqual(fukan(withBarrelChanged(slow, barrel.id, { alone: false }), LAGOON_CANNON.objectId, `${CANNON_TARGET_LINK}.IsFukan`), { $bool: true });
  assert.deepEqual(fukan(withBarrelChanged(slow, barrel.id, { slow: false }), LONE_BARREL.objectId, "IsFukan"), { $bool: false });
  assert.throws(() => withBarrelChanged(up, barrel.id, { slow: "yes" }), /slow/);
});

test("a sublayer's Barrel is exported relative to its arrival, and two Barrels make two cannons of their own", () => {
  const sublayer = withModInfo(newSublayer(), INFO);
  const arrival = (sublayer as Extract<ModDocument, { kind: "sublayer" }>).arrival.position;
  let document = withPlacement(withPlacement(sublayer, newBarrel([arrival[0] + 10, arrival[1], arrival[2]])), newBarrel([arrival[0] - 10, arrival[1], arrival[2]]));
  const barrels = document.placements.filter(isBarrel);
  assert.equal(barrels.length, 2);
  document = withBarrelPartMoved(document, barrels[0]!.id, "landing", [arrival[0] + 10, arrival[1] + 90, arrival[2] + 60]);
  const made = operations(modPatch(document, () => undefined, VERSIONS).text);
  const first = made.find((operation) => operation["idSeed"] === `${barrels[0]!.id}/barrel/switch`);
  const second = made.find((operation) => operation["idSeed"] === `${barrels[1]!.id}/barrel/switch`);
  assert.ok(first !== undefined && second !== undefined);
  assert.deepEqual(first["moveTo"], { X: 10, Y: 0, Z: 0 });
  assert.equal(first["toMap"], undefined, "a sublayer's copies go to the sublayer");
  assert.deepEqual(first["linkedOffsets"], { [CANNON_LANDING_LINK]: { X: 0, Y: 90, Z: 60 } });
  assert.notDeepEqual(first["linkIdSeeds"], second["linkIdSeeds"], "each its own target, landing and switch");
});

test("a shot's tag: how far along the ground, or how high when it goes straight up", () => {
  assert.equal(shotLength([0, 0, 0], [30, 12, 40]), 50);
  assert.equal(shotLength([0, -158, 4], [0, -65, 4]), 93);
});

/** A game layer holding `count` lone Barrels, 20 m apart along +X, 10 m up. */
function withBarrels(count: number): { document: ModDocument; ids: string[] } {
  let document = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
  for (let index = 0; index < count; index++) {
    document = withPlacement(document, newBarrel([index * 20, 10, 0]));
    const id = document.placements.at(-1)!.id;
    document = withBarrel(document, id, withAlone(barrelOf(placementOf(document, id)), true));
  }
  return { document, ids: document.placements.map((placement) => placement.id) };
}
const placementOf = (document: ModDocument, id: string): ModPlacement => document.placements.find((placement) => placement.id === id)!;
const shotOf = (document: ModDocument, id: string): BarrelShot => barrelOf(placementOf(document, id));
/** The document with a Barrel shooting into another, as every change leaves it. */
const into = (document: ModDocument, from: string, to: string): ModDocument => withTidiedPlacements(withBarrel(document, from, withTarget(shotOf(document, from), { kind: "barrel", id: to })));

test("a Barrel that shoots into another lands on it, wherever it goes, and faces it; a landing put by hand is a place again", () => {
  const { document, ids: [a, b] } = withBarrels(2) as { document: ModDocument; ids: [string, string] };
  const chained = into(document, a, b);
  assert.deepEqual(shotOf(chained, a).landing, [20, 10, 0]);
  assert.equal(placementOf(chained, a).rotation[1], 90);
  assert.equal(withTidiedPlacements(chained), chained, "nothing to change: the same document (the history compares them)");
  const moved = withTidiedPlacements(withPlacementTransformed(chained, b, { position: [0, 30, 40] }));
  assert.deepEqual([shotOf(moved, a).landing, placementOf(moved, a).rotation[1]], [[0, 30, 40], 0]);
  const byHand = withBarrelPartMoved(moved, a, "landing", [5, 5, 5]);
  assert.deepEqual([shotOf(byHand, a).landing, shotOf(byHand, a).to], [[5, 5, 5], undefined]);
  // The one it shot into deleted: a place, where it landed.
  const alone = withTidiedPlacements(withoutPlacements(moved, [b]));
  assert.deepEqual([shotOf(alone, a).landing, shotOf(alone, a).to], [[0, 30, 40], undefined]);
  // Kept in the session; a chain that comes back to its start, written by hand, is broken as it opens.
  assert.deepEqual(shotOf(readModDocument(JSON.parse(JSON.stringify(chained)), "test"), a), shotOf(chained, a));
  const loop = withBarrel(chained, b, withTarget(shotOf(chained, b), { kind: "barrel", id: a }));
  const opened = withBarrelsFollowing(loop);
  assert.deepEqual([shotOf(opened, a).to, shotOf(opened, b).to], [undefined, { kind: "barrel", id: a }]);
  assert.throws(() => readModDocument(JSON.parse(JSON.stringify(withBarrel(chained, a, withTarget(shotOf(chained, a), { kind: "rail", id: b } as never)))), "test"), /to\.kind/);
});

test("the barrels offered for a chain are the others, but those that would come back; the last of a chain is made first", () => {
  const { document, ids: [a, b, c] } = withBarrels(3) as { document: ModDocument; ids: [string, string, string] };
  const chain = into(into(document, a, b), b, c);
  assert.deepEqual(nextBarrels(chain, a).map(({ id }) => id), [b, c]);
  assert.deepEqual(nextBarrels(chain, c).map(({ id }) => id), [], "a and b both come to c");
  assert.deepEqual(lastOfChainFirst(chain.placements).map(({ id }) => id), [c, b, a]);
  assert.throws(() => withBarrelChanged(chain, c, { shootTo: a }), /come back/);
});

test("a base only starts a chain, and always waits for the player: no barrel shoots into it, it never shoots by itself", () => {
  const { document, ids: [a, b] } = withBarrels(2) as { document: ModDocument; ids: [string, string] };
  const chained = withBarrelChanged(into(document, a, b), b, { shootsByItself: true });
  const onBase = withTidiedPlacements(withBarrelChanged(chained, b, { alone: false }));
  assert.deepEqual([shotOf(onBase, b).itself, shotOf(onBase, a).to, shotOf(onBase, a).landing], [undefined, undefined, [20, 10, 0]]);
  assert.deepEqual(nextBarrels(onBase, a), []);
  assert.throws(() => withBarrelChanged(onBase, a, { shootTo: b }), /has a base/);
  assert.throws(() => withBarrelChanged(onBase, b, { shootsByItself: true }), /always waits/);
  assert.equal(shotOf(withBarrelChanged(onBase, b, { alone: true, shootsByItself: true }), b).itself, true);
  // From a base into a barrel alone: a chain, kept, when it is high enough to lean at.
  assert.throws(() => withBarrelChanged(onBase, b, { shootTo: a }), /too low/);
  assert.deepEqual(nextBarrels(onBase, b), []);
  const above = withPlacementTransformed(onBase, a, { position: [0, 60, 0] });
  assert.deepEqual(nextBarrels(above, b).map(({ id }) => id), [a]);
  assert.deepEqual(shotOf(withTidiedPlacements(withBarrelChanged(above, b, { shootTo: a })), b), { ...shotOf(onBase, b), to: { kind: "barrel", id: a }, landing: [0, 60, 0] });
  // A session saved with a base that shoots by itself: it waits.
  const saved = JSON.parse(JSON.stringify(onBase)) as { placements: { id: string; barrel: Record<string, unknown> }[] };
  saved.placements.find((placement) => placement.id === b)!.barrel["itself"] = true;
  assert.equal(shotOf(readModDocument(saved, "test"), b).itself, undefined);
});

test("a chain pasted shoots into its own copies; a Barrel pasted without the next one, to the place beside it", () => {
  const { document, ids: [a, b] } = withBarrels(2) as { document: ModDocument; ids: [string, string] };
  const chained = into(document, a, b);
  const both = withPastedPlacements(chained, [placementOf(chained, a), placementOf(chained, b)], [0, 0, 100]);
  assert.deepEqual(shotOf(both.document, both.ids[0]!).to, { kind: "barrel", id: both.ids[1] });
  assert.deepEqual(shotOf(both.document, both.ids[0]!).landing, [20, 10, 100]);
  assert.equal(withTidiedPlacements(both.document), both.document);
  const one = withPastedPlacements(chained, [placementOf(chained, a)], [0, 0, 100]);
  assert.deepEqual([shotOf(one.document, one.ids[0]!).to, shotOf(one.document, one.ids[0]!).landing], [undefined, [20, 10, 100]]);
});

test("a Barrel that shoots to an element lands on the same point of it when it is moved, turned or stretched", () => {
  const { document, ids: [a] } = withBarrels(1) as { document: ModDocument; ids: [string] };
  const built = withPlacement(document, { assetKey: "builtin:VoxelSolid", label: "Island", position: [50, 0, 0], rotation: [0, 0, 0], scale: [2, 0.4, 2], solid: { form: "cube", effect: "write", material: "Rock_Type_00" } });
  const island = placementOf(built, built.placements.at(-1)!.id);
  assert.ok(canLandOn(island) && !canLandOn(placementOf(built, a)));
  const top = topOfBlock(built, island)!;
  assert.ok(Math.abs(top[1] - 2) < 0.06, `a block 4 m high, its middle at 0: ${top[1]}`);
  assert.deepEqual([top[0], top[2]], [50, 0]);
  const aimed = withTidiedPlacements(withBarrelToElement(built, a, island, [55, 2, 0]));
  assert.deepEqual(shotOf(aimed, a).landing, [55, 2, 0]);
  const moved = withTidiedPlacements(withPlacementTransformed(aimed, island.id, { position: [0, 20, 0], rotation: [0, 90, 0], scale: [4, 0.4, 2] }));
  // 5 m along the block's own +X, twice as long now, turned a quarter around the vertical.
  assert.deepEqual(shotOf(moved, a).landing, [0, 22, -10]);
  // The AI, without the window: a block's top is known; an element of the game's needs its landing.
  const chosen = withBarrelChanged(built, a, { shootTo: island.id }, (element) => topOfBlock(built, element));
  assert.deepEqual([shotOf(chosen, a).to?.id, shotOf(chosen, a).landing], [island.id, top]);
  const tree = withPlacement(built, { assetKey: "captured-tree", label: "Tree", position: [0, 0, 9], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const treeId = tree.placements.at(-1)!.id;
  assert.throws(() => withBarrelChanged(tree, a, { shootTo: treeId }), /give landing too/);
  assert.deepEqual(shotOf(withBarrelChanged(tree, a, { shootTo: treeId, landing: [0, 6, 9] }), a).landing, [0, 6, 9]);
  assert.equal(shotOf(withBarrelChanged(chosen, a, { shootTo: null }), a).to, undefined);
  assert.equal(shotOf(withBarrelChanged(chosen, a, { fast: true }), a).to?.id, island.id, "it stays when not given");
});

test("a chain is exported as the game writes its own: the next barrel in the link of the one before, which has no landing", () => {
  const { document, ids: [a, b, c] } = withBarrels(3) as { document: ModDocument; ids: [string, string, string] };
  const chain = withBarrelChanged(into(into(document, a, b), b, c), b, { shootsByItself: true });
  const made = operations(modPatch(chain, () => undefined, VERSIONS).text).filter((operation) => operation["objectId"] === LONE_BARREL.objectId);
  assert.deepEqual(made.map((operation) => operation["idSeed"]), [c, b, a].map((id) => `${id}/barrel-alone/barrel`));
  const [last, middle, first] = made as [Record<string, unknown>, Record<string, unknown>, Record<string, unknown>];
  const link = (operation: Record<string, unknown>): unknown => (operation["set"] as Record<string, unknown>)["Links.CannonBarrelTarget_NextBarrel"];
  assert.deepEqual([last["takes"], middle["takes"], first["takes"]], [undefined, [`${c}/barrel-alone/barrel`], [`${b}/barrel-alone/barrel`]]);
  assert.equal(link(last), undefined);
  assert.equal((link(first) as { $node: string }[])[0]?.$node, `${b}/barrel-alone/barrel`);
  assert.deepEqual([first["remove"], first["linkedOffsets"], first["linkIdSeeds"]], [["Links.PlayerTargetPos"], undefined, undefined]);
  assert.deepEqual([last, middle, first].map((operation) => (operation["set"] as Record<string, unknown>)["IsShootNoWait"]), [undefined, { $bool: true }, undefined]);
  // From a base: the same link, its barrel leaning at the next one; straight under it, upright and not the direct shot.
  const fromBase = (next: [number, number, number]): Record<string, unknown> => {
    const moved = withPlacementTransformed(withBarrelChanged(chain, a, { alone: false }), b, { position: next });
    return operations(modPatch(withTidiedPlacements(moved), () => undefined, VERSIONS).text).find((operation) => operation["objectId"] === LAGOON_CANNON.objectId)!;
  };
  const poseOf = (operation: Record<string, unknown>): unknown[] =>
    ["Rotate.X", "Rotate.Y", "IsKeepPose", "IsDirect", "ParabolaHeight"].map((field) => (operation["set"] as Record<string, unknown>)[`${CANNON_TARGET_LINK}.${field}`]);
  const leaning = fromBase([30, 47.68, 0]);
  assert.deepEqual([leaning["takes"], leaning["linkedOffsets"]], [[`${b}/barrel-alone/barrel`], undefined]);
  assert.equal(((leaning["set"] as Record<string, unknown>)[`${CANNON_TARGET_LINK}.Links.CannonBarrelTarget_NextBarrel`] as { $node: string }[])[0]?.$node, `${b}/barrel-alone/barrel`);
  assert.deepEqual(poseOf(leaning), [{ $f32: 45 }, { $f32: 90 }, { $bool: true }, { $bool: true }, { $f32: 5 }]);
  const under = fromBase([0, 40, 0]);
  assert.deepEqual(under["takes"], [`${b}/barrel-alone/barrel`]);
  assert.deepEqual(poseOf(under), [undefined, undefined, undefined, { $bool: false }, { $f32: 5 }]);
  // Moved too low to lean at: DK is shot over it, without the link.
  const low = fromBase([20, 10, 0]);
  assert.deepEqual([low["takes"], low["linkedOffsets"]], [undefined, { [CANNON_LANDING_LINK]: { X: 20, Y: 27.68, Z: 0 } }]);
  // The next one put on a base: a place, where DK lands on it.
  const onBase = withBarrelChanged(chain, c, { alone: false });
  const toBase = operations(modPatch(onBase, () => undefined, VERSIONS).text).find((operation) => operation["idSeed"] === `${b}/barrel-alone/barrel`)!;
  assert.deepEqual([link(toBase), toBase["takes"], toBase["linkedOffsets"]], [undefined, undefined, { [LONE_BARREL.landingLink]: { X: 20, Y: 0, Z: 0 } }]);
});
