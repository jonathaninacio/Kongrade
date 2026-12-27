/**
 * The patch of a sublayer names no map and no scenario. It says where its two tunnels are. The patcher places it, so it
 * cannot be applied as the patch of a map.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { SUBLAYER_MAP } from "../../core/bnzon/patchTypes.ts";
import { chainMapOf } from "../../patcher/library/modLibrary.ts";
import { inventedSource } from "../support/inventedMaps.ts";
import { COPY, sublayerText, TUNNELS } from "../support/sublayerTexts.ts";

test("a sublayer patch is read: its tunnels, no map (the sublayer stand-in), its operations naming none", () => {
  const patch = parseBnzon(sublayerText([COPY, { operation: "addPreloadEntries", entries: ["Pack/Actor/Rock.pack"] }]));
  assert.equal(patch.kind, "sublayer");
  assert.equal(patch.map, SUBLAYER_MAP);
  assert.deepEqual(patch.tunnels.exit, { position: [40, -60, 10], direction: 90, radius: 15 });
  const copy = patch.operations[0];
  assert.ok(copy?.operation === "copyObject");
  assert.equal(copy.toMap, SUBLAYER_MAP);
  assert.equal(copy.fromMap, "RaceLevelStage", "it still copies from a game map");
});

test("a map patch is still a map patch when it does not say (kind and tunnels absent)", () => {
  const text = sublayerText([], { kind: undefined, arrival: undefined, exit: undefined, map: "RaceLevelStage", scenario: 1 });
  const patch = parseBnzon(text);
  assert.equal(patch.kind, "map");
  assert.deepEqual(patch.tunnels, { arrival: null, exit: null });
  // A patch for a level of the game can have a tunnel, as the modatory mod does. Its place is one of the map, and the
  // patcher makes it.
  const exit = { position: { X: 5, Y: -90, Z: 7 }, direction: 45, radius: 15 };
  assert.deepEqual(
    parseBnzon(text.replace('"operations"', `"exit":${JSON.stringify(exit)},"operations"`)).tunnels.exit,
    { position: [5, -90, 7], direction: 45, radius: 15 },
  );
});

test("what a sublayer patch may not say: a map, a scenario, an operation's map, a tunnel wrong", () => {
  assert.throws(() => parseBnzon(sublayerText([], { map: "RaceLevelStage" })), /names no map and no scenario/);
  assert.throws(() => parseBnzon(sublayerText([], { scenario: 1 })), /names no map and no scenario/);
  assert.throws(
    () => parseBnzon(sublayerText([{ ...COPY, toMap: "RaceLevelStage" }])),
    /operations\[0\]\.toMap: an operation of a sublayer patch names no map/,
  );
  assert.throws(() => parseBnzon(sublayerText([], { exit: undefined })), /patch\.exit must be an object/);
  assert.throws(() => parseBnzon(sublayerText([], { exit: { ...TUNNELS.exit, radius: 0 } })), /patch\.exit\.radius/);
  assert.throws(() => parseBnzon(sublayerText([], { arrival: { ...TUNNELS.arrival, position: { X: 1, Y: 0, Z: 0 } } })), /relative to its arrival tunnel/);
  assert.throws(() => parseBnzon(sublayerText([], { kind: "floor" })), /patch\.kind/);
});

test("a sublayer patch says its layers' names (at most one per layer); a return cannon is a sublayer's only", () => {
  assert.deepEqual(parseBnzon(sublayerText([], { layerCount: 2, sublayerNames: ["Cave", "Grotto"] })).sublayerNames, ["Cave", "Grotto"]);
  assert.deepEqual(parseBnzon(sublayerText([])).sublayerNames, []);
  assert.throws(() => parseBnzon(sublayerText([], { sublayerNames: ["A", "B"] })), /gives 2 names for 1 layer/);
  const cannon = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };
  const read = parseBnzon(sublayerText([cannon])).operations[0];
  assert.ok(read?.operation === "addReturnCannon");
  assert.deepEqual(read.position, [5, -20, 0]);
  const asMap = sublayerText([{ ...cannon, map: "RaceLevelStage" }], {
    kind: undefined,
    arrival: undefined,
    exit: undefined,
    map: "RaceLevelStage",
    scenario: 1,
  });
  assert.throws(() => parseBnzon(asMap), /belongs to a sublayer patch/);
});

test("a sublayer patch is not applied as a map patch: the patcher places it", () => {
  const patch = parseBnzon(sublayerText([]));
  assert.throws(() => applyBnzonPatch(patch, inventedSource({})), /is a sublayer mod/);
});

test("in the patcher's list, a sublayer mod is in the modatory mod's chain", () => {
  const modatory = { patch: { map: "RaceLevelStage" } };
  assert.equal(chainMapOf(SUBLAYER_MAP, modatory), "RaceLevelStage");
  assert.equal(chainMapOf(SUBLAYER_MAP, null), SUBLAYER_MAP);
  assert.equal(chainMapOf("OtherStage", modatory), "OtherStage");
});
