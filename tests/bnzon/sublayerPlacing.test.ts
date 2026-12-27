/**
 * A sublayer placed under the floor above it: its pieces, its exit, its limits, its turn.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { placeSublayer } from "../../core/bnzon/placeSublayer.ts";
import { floorAboveOf } from "../../core/bnzon/sublayer/floorAbove.ts";
import { returnCannonLanding } from "../../core/bnzon/sublayer/returnCannon.ts";
import { sublayerExitBottom } from "../../core/bnzon/sublayer/worldLimits.ts";
import { tunnelOperations } from "../../core/bnzon/tunnels/tunnelOperations.ts";
import { turnPoint, turnRotation } from "../../core/bnzon/turnAround.ts";
import { present } from "../support/present.ts";
import { COPY, MODATORY_EXIT, modatoryText, sublayerText } from "../support/sublayerTexts.ts";

test("a sublayer is placed under the floor above: moved under its tube, its floor, death zone, exit and return cannon made", () => {
  const above = floorAboveOf(parseBnzon(modatoryText()));
  assert.ok(above !== null);
  assert.deepEqual([above.floor, above.bottom, above.scenario], [1100, -600, 3]);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const sublayer = parseBnzon(sublayerText([COPY, cannon, { operation: "addPreloadEntries", entries: ["Pack/Actor/Rock.pack"] }]));
  const { patch, floor } = placeSublayer(sublayer, above, true);
  assert.equal(patch.kind, "map");
  assert.equal(patch.map, "RaceLevelStage");
  assert.deepEqual(patch.tunnels, { arrival: null, exit: null });
  // The operations of the sublayer come after the ones that the patcher makes. Its floor must exist before its
  // bananas.
  const copy = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.toMap, copy.scenarios, copy.moveTo], ["RaceLevelStage", [3], [265.8 + 1, -600 + 2, 174 + 3]]);
  // The next floor has its number. Its exit moved with it, and the tube goes down under its death zone.
  assert.equal(floor.floor, 1101);
  assert.deepEqual(floor.exit.position, [265.8 + 40, -660, 174 + 10]);
  assert.equal(floor.bottom, sublayerExitBottom(-660));
  // The return cannon is a copy of the one of the Lagoon, at its own place. It lands DK on the ring of the exit
  // above, behind its arrow: on the side −Z when the exit faces 0°.
  const cannonCopy = patch.operations.find((operation) =>
    operation.operation === "copyObject" && operation.fromMap === "LakeLevelStage" && operation.toList === "ObjectList");
  assert.ok(cannonCopy?.operation === "copyObject");
  assert.deepEqual(cannonCopy.moveTo, [270.8, -620, 174]);
  assert.deepEqual(returnCannonLanding({ ...MODATORY_EXIT, position: [265.8, -27.2, 174] }), [265.8, -27.2, 156.5]);
  const names = patch.operations.map((operation) => operation.operation);
  assert.equal(names.filter((name) => name === "setDataValue").length, 0, "the Seal material is the modatory mod's to add");
  const deathZone = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/death-zone");
  assert.ok(deathZone?.operation === "copyObject");
  assert.deepEqual(deathZone.moveTo, [305.8, -660 - 75, 184]);
  // The last floor is closed: it has a plug, and no peg.
  assert.ok(patch.operations.some((operation) => operation.operation === "addVoxelPiece" && operation.name.endsWith("_TunnelOutPlug")));
  assert.ok(!names.includes("copySwitch"));
  assert.ok(placeSublayer(sublayer, above, false).patch.operations.some((operation) => operation.operation === "copySwitch"), "open: its peg's saved switch");
});

test("a floor above in every scenario: its tunnel and the sublayer under it are made in each", () => {
  const modatory = parseBnzon(sublayerText([], {
    kind: undefined,
    arrival: undefined,
    exit: MODATORY_EXIT,
    map: "RaceLevelStage",
    scenario: [3, 1, 2],
    name: "Exit",
    idNamespace: "test/exit",
    risky: true,
  }));
  const above = floorAboveOf(modatory);
  assert.ok(above !== null);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const first = placeSublayer(parseBnzon(sublayerText([COPY, cannon])), above, false);
  const second = placeSublayer(parseBnzon(sublayerText([COPY])), first.floor, true);
  for (const operations of [tunnelOperations(modatory, false), first.patch.operations, second.patch.operations]) {
    const scenarios = operations.flatMap((operation) => ("scenarios" in operation ? [String(operation.scenarios)] : []));
    assert.deepEqual([...new Set(scenarios)], ["1,2,3"]);
  }
});

test("turning around the vertical: a point around a centre, a game rotation (Z, Y, X) composed, a pure turn kept exact", () => {
  assert.deepEqual(turnPoint([10, 5, 0], [0, 0, 0], 90), [0, 5, -10], "the direction 90° (+X) turned by 90° is 180° (−Z)");
  assert.deepEqual(turnRotation([0, 350, 0], 20), [0, 10, 0]);
  // Turned and then turned back, the element has the same turn, to 1/10000 of a degree.
  const there = turnRotation([30, 40, 50], 75);
  const back = turnRotation(there, -75);
  back.forEach((value, index) => assert.ok(Math.abs(value - present([30, 40, 50][index])) < 1e-3, `${back}`));
});

test("a sublayer is turned so that its arrival faces as the exit above: places, turns, its exit and death zone with it", () => {
  // The exit above faces 90° and the arrival faces 0°, so the sublayer turns by 90°.
  const above = {
    map: "RaceLevelStage",
    scenario: 3,
    scenarios: [3],
    floor: 1100,
    floorIndex: 1,
    exit: { position: [100, -27, 50] as const, direction: 90, radius: 15 },
    bottom: -600,
    worldBorder: 130,
    fogZones: [],
  };
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 0, Y: -20, Z: 10 }, rotationY: 90 };
  const sublayer = parseBnzon(sublayerText([COPY, cannon]));
  const { patch, floor } = placeSublayer(sublayer, above, true);
  const copy = patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "p1/a");
  assert.ok(copy?.operation === "copyObject");
  // The point (1, 2, 3) turned by 90° is (3, 2, −1). It is then moved under the tube above.
  assert.deepEqual(copy.moveTo, [103, -598, 49]);
  assert.equal(copy.turnY, 90);
  // The exit is at (40, −60, 10) from the arrival, and faces 90°. Once the sublayer has turned, it is at (10, −60,
  // −40) from the arrival, and faces 180°.
  assert.deepEqual(floor.exit.position, [110, -660, 10]);
  assert.equal(floor.exit.direction, 180);
  const made = patch.operations.find((operation) =>
    operation.operation === "copyObject" && operation.fromMap === "LakeLevelStage" && operation.toList === "ObjectList");
  assert.ok(made?.operation === "copyObject");
  assert.deepEqual(made.moveTo, [110, -620, 50]);
});

test("a placed sublayer is a floor of its level: its floor area (the level's own, next index), map border, banana line, intro and landing", () => {
  const above = present(floorAboveOf(parseBnzon(modatoryText())));
  const boxes = {
    mapBorder: { position: { X: 0, Y: -30, Z: 0 }, scale: { X: 20, Y: 8, Z: 20 } },
    floorArea: { position: { X: 0, Y: -30, Z: 0 }, scale: { X: 20, Y: 6, Z: 20 } },
    landing: { position: { X: 0, Y: -50, Z: 0 }, scale: { X: 6, Y: 2, Z: 6 } },
  };
  const first = placeSublayer(parseBnzon(sublayerText([], boxes)), above, false);
  const second = placeSublayer(parseBnzon(sublayerText([], { idNamespace: "test/grotto" })), first.floor, true);
  assert.deepEqual([first.floor.floor, first.floor.floorIndex, second.floor.floor, second.floor.floorIndex], [1101, 2, 1102, 3]);
  const area = first.patch.operations.find((operation) => operation.operation === "copyObject" && operation.idSeed === "sublayer/floor-area");
  assert.ok(area?.operation === "copyObject");
  assert.equal(area.fromMap, "RaceLevelStage", "the level's own floor area: its music and environment");
  assert.deepEqual(area.moveTo, [265.8, -630, 174]);
  const line = first.patch.operations.find((operation) => operation.operation === "appendDataEntry");
  assert.ok(line?.operation === "appendDataEntry");
  // A list that is not complete is refused.
  assert.throws(() => parseBnzon(sublayerText([], { landing: boxes.landing })), /gives its floor boxes together/);
});
