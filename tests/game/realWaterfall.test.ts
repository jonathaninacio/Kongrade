/**
 * A water flow of the game (a waterfall: a `WaterVoxelFlow` holding its own rail, "Links.WaterFlowGraphRail.0", two
 * nodes one above the other) copied by the patcher into the real rhinodrome: its rail goes with it (moved, turned), is
 * its own (new identifiers, its edge joining its new nodes), and `railPoints` shapes it. Not yet tested in game.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

/** A small fall of the rhinodrome: its rail from (0.8, 32, 250.4) down to (0.8, -4.2, 250.4), the flow at y -2.5. */
const FALL = "d20ea6b8-9fea-47ed-a152-9598b6454a23";

type Json = Record<string, TaggedJson>;

function patchOf(operation: object): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name: "test",
    author: "test",
    idNamespace: "test/waterfall",
    map: "RaceLevelStage",
    scenario: 1,
    operations: [{ operation: "copyObject", fromMap: "RaceLevelStage", fromScenario: 1, fromList: "ObjectList", objectId: FALL, toMap: "RaceLevelStage", scenarios: [1], idSeed: "fall", ...operation }],
  });
}

function flows(files: ReadonlyMap<string, Uint8Array>): Json[] {
  const stored = files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined);
  const root = readByml(readSarc(decompressZstd(stored)).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(root !== null);
  const list = valueAt(root, "0.ObjectList");
  assert.ok(Array.isArray(list));
  return list.filter((item): item is Json => typeof item === "object" && item !== null && !Array.isArray(item) && item["UnitConfigName"] === "WaterVoxelFlow");
}

const point = (value: TaggedJson | undefined): number[] => ["X", "Y", "Z"].map((axis) => Number(((value as Json)[axis] as { $f32: number }).$f32));
const railOf = (flow: Json): Json => ((flow["Links"] as Json)["WaterFlowGraphRail"] as Json[])[0] as Json;
const nodesOf = (rail: Json): Json[] => rail["Nodes"] as Json[];
const edgeOf = (rail: Json): Json => (rail["Edges"] as Json[])[0] as Json;

function near(actual: number[], expected: readonly number[], what: string): void {
  actual.forEach((value, index) => assert.ok(Math.abs(value - (expected[index] ?? 0)) < 1e-3, `${what}: ${actual.join(", ")} instead of ${expected.join(", ")}`));
}

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("a waterfall copied into the real rhinodrome", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("a waterfall copied whole: its rail goes with it and is its own", () => {
    const all = flows(applyBnzonPatch(parseBnzon(patchOf({ moveTo: { X: 100, Y: 0, Z: 0 } })), romfs).files);
    const original = all.find((flow) => flow["Id"] === FALL);
    const copy = all.at(-1);
    assert.ok(original !== undefined && copy !== undefined && copy !== original);
    // Moved by the flow's own offset: (100, 0, 0) - (0.8, -2.5, 250.4).
    const [top, bottom] = nodesOf(railOf(copy));
    near(point(top?.["Translate"]), [100, 34.5, 0], "the top node");
    near(point(bottom?.["Translate"]), [100, -1.7, 0], "the bottom node");
    const edge = edgeOf(railOf(copy));
    near(point((edge["ControlPoints"] as Json[])[0]), [100, 34.5, 0], "the edge's first control point");
    // Its own identifiers; its edge joins its new nodes; the original's rail is as it was.
    const originalRail = railOf(original);
    assert.notEqual(railOf(copy)["Id"], originalRail["Id"]);
    assert.notEqual(top?.["Id"], nodesOf(originalRail)[0]?.["Id"]);
    assert.notEqual(top?.["Guid"], nodesOf(originalRail)[0]?.["Guid"]);
    assert.deepEqual([edge["From"], edge["To"]], [top?.["Guid"], bottom?.["Guid"]]);
    assert.notEqual(edge["Id"], edgeOf(originalRail)["Id"]);
    near(point(nodesOf(originalRail)[0]?.["Translate"]), [0.8, 32, 250.4], "the original's top node");
  });

  test("railPoints shapes the rail from the copy's place, before its turn", () => {
    const patch = patchOf({ moveTo: { X: 100, Y: 0, Z: 0 }, railPoints: { "Links.WaterFlowGraphRail.0": [{ X: 0, Y: 60, Z: 0 }, { X: 20, Y: 0, Z: 0 }] }, turnY: 90 });
    const copy = flows(applyBnzonPatch(parseBnzon(patch), romfs).files).at(-1);
    assert.ok(copy !== undefined);
    const [top, bottom] = nodesOf(railOf(copy));
    near(point(top?.["Translate"]), [100, 60, 0], "the top node");
    // 20 m along +X, turned 90° around the vertical: 20 m along -Z.
    near(point(bottom?.["Translate"]), [100, 0, -20], "the bottom node");
    const controls = edgeOf(railOf(copy))["ControlPoints"] as Json[];
    near(point(controls[0]), [100, 60, 0], "the first control point");
    near(point(controls[1]), [100, 0, -20], "the second control point");
    assert.throws(() => applyBnzonPatch(parseBnzon(patchOf({ moveTo: { X: 0, Y: 0, Z: 0 }, railPoints: { "Links.WaterFlowGraphRail.0": [{ X: 0, Y: 1, Z: 0 }, { X: 0, Y: 0, Z: 0 }, { X: 0, Y: 2, Z: 0 }] } })), romfs), /3 points .* 2 nodes/);
  });
}
