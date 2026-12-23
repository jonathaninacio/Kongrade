/**
 * A RecycleVoxel pair of Create, exported (editor/viewer/modExport.ts) and applied by the patcher to the real
 * rhinodrome: a copy of the game's pair `RECYCLE_VOXEL_MODEL` (Branch), box A where Create shows it, box B (its
 * "Links.RecycleTarget.0") at its offset from A ("linkedOffsets"), each turned, both of box A's size, with new identifiers and the
 * preload lines of its actor. The pair works in game.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { turnPoint } from "../../core/bnzon/turnAround.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { newGameLayer, newRecyclePair, withModInfo, withPlacement } from "../../editor/viewer/modDocument.ts";
import { modPatch, RECYCLE_VOXEL_MODEL } from "../../editor/viewer/modExport.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Recycle", layerCount: 1, sublayerNames: [] as string[], author: "Test", version: "1.0", description: "A pair.", contact: "", website: null, releaseNotes: null };

/** The rhinodrome's objects of scenario 1 after the patch. */
function raceObjects(files: ReadonlyMap<string, Uint8Array>): TaggedJson[] {
  const stored = files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined, "the rhinodrome is written");
  const root = readByml(readSarc(decompressZstd(stored)).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(root !== null);
  const list = valueAt(root, "0.ObjectList");
  assert.ok(Array.isArray(list));
  return list;
}

/** The value at a dotted path of JSON already read ("Links.RecycleTarget.0.Translate"). */
function pick(object: TaggedJson, path: string): TaggedJson {
  let value: TaggedJson = object;
  for (const part of path.split(".")) {
    assert.ok(typeof value === "object" && value !== null, `no value at "${path}"`);
    const next: TaggedJson | undefined = Array.isArray(value) ? value[Number(part)] : (value as Record<string, TaggedJson>)[part];
    assert.ok(next !== undefined, `no value at "${path}"`);
    value = next;
  }
  return value;
}

function vectorOf(object: TaggedJson, path: string): number[] {
  const value = pick(object, path);
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value), path);
  return ["X", "Y", "Z"].map((axis) => {
    const component = (value as Record<string, TaggedJson>)[axis];
    assert.ok(typeof component === "object" && component !== null && "$f32" in component, `${path}.${axis}`);
    return Number(component["$f32"]);
  });
}

function near(actual: number[], expected: readonly number[], what: string): void {
  actual.forEach((value, index) => assert.ok(Math.abs(value - (expected[index] ?? 0)) < 1e-3, `${what}: ${actual.join(", ")} instead of ${expected.join(", ")}`));
}

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("a RecycleVoxel pair in the real rhinodrome", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("a RecycleVoxel pair of Create is copied into the real rhinodrome, both boxes placed and turned, B of A's size", () => {
    const pair = { ...newRecyclePair([200, 40, -30]), rotation: [0, 30, 0] as [number, number, number], scale: [6, 2, 6] as [number, number, number] };
    const withTarget = { ...pair, target: { position: [212, 45, -27] as [number, number, number], rotation: [0, 90, 0] as [number, number, number], scale: [4, 3, 8] as [number, number, number] } };
    const mod = withPlacement(withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO), withTarget);
    const exported = modPatch(mod, () => undefined, VERSIONS);
    assert.deepEqual(exported.pending, [], "nothing of the pair is left out");
    const result = applyBnzonPatch(parseBnzon(exported.text), romfs);
    const objects = raceObjects(result.files);
    const boxA = objects[objects.length - 1] ?? null;
    assert.ok(typeof boxA === "object" && boxA !== null && !Array.isArray(boxA));
    assert.equal(boxA["UnitConfigName"], "RecycleVoxel");
    assert.notEqual(boxA["Id"], RECYCLE_VOXEL_MODEL.id);
    assert.equal(boxA["PlacementFileName"], "RaceLevelStage");
    near(vectorOf(boxA, "Translate"), [200, 40, -30], "box A's place");
    near(vectorOf(boxA, "Rotate"), [0, 30, 0], "box A's turn");
    near(vectorOf(boxA, "Scale"), [6, 2, 6], "box A's size");
    const boxB = pick(boxA, "Links.RecycleTarget.0");
    assert.ok(typeof boxB === "object" && boxB !== null && !Array.isArray(boxB));
    assert.equal(boxB["UnitConfigName"], "RecycleVoxel");
    assert.notEqual(boxB["Id"], "1f0ffa04-bbd2-4dbf-a894-8161b51984c5", "box B has its own new Id");
    assert.equal(boxB["PlacementFileName"], "RaceLevelStage");
    near(vectorOf(boxB, "Translate"), [212, 45, -27], "box B's place");
    near(vectorOf(boxB, "Rotate"), [0, 90, 0], "box B's turn");
    near(vectorOf(boxB, "Scale"), [6, 2, 6], "box B has box A's size, whatever an older file kept for it");
    // Its actor's preload lines, added to the rhinodrome's list of the scenario.
    const preloadFile = [...result.files.keys()].find((path) => path.includes("PreLoadList/RaceLevelStage"));
    assert.ok(preloadFile !== undefined, "the preload list is written");
    const preloadText = Buffer.from(decompressOrNot(result.files.get(preloadFile) ?? new Uint8Array(), preloadFile)).toString("latin1");
    for (const line of RECYCLE_VOXEL_MODEL.preload) {
      assert.ok(preloadText.includes(line), line);
    }
  });

  test("a turned copy turns its linked box B around box A (as the placing of a sublayer does)", () => {
    const patch = JSON.stringify({
      format: "bnzon",
      formatVersion: 1,
      recompVersion: VERSIONS.recompVersion,
      game: "Donkey Kong Bananza",
      gameVersion: VERSIONS.gameVersion,
      tool: "test",
      name: "test",
      author: "test",
      idNamespace: "test/recycle",
      map: "RaceLevelStage",
      scenario: 1,
      operations: [
        {
          operation: "copyObject",
          fromMap: RECYCLE_VOXEL_MODEL.map,
          fromScenario: RECYCLE_VOXEL_MODEL.scenario,
          fromList: "ObjectList",
          objectId: RECYCLE_VOXEL_MODEL.id,
          toMap: "RaceLevelStage",
          scenarios: [1],
          idSeed: "pair",
          moveTo: { X: 100, Y: 0, Z: 0 },
          linkedOffsets: { "Links.RecycleTarget.0": { X: 10, Y: 2, Z: 0 } },
          turnY: 90,
        },
      ],
    });
    const objects = raceObjects(applyBnzonPatch(parseBnzon(patch), romfs).files);
    const boxA = objects[objects.length - 1] ?? null;
    assert.ok(typeof boxA === "object" && boxA !== null && !Array.isArray(boxA));
    near(vectorOf(boxA, "Translate"), [100, 0, 0], "box A stays at its place");
    near(vectorOf(boxA, "Links.RecycleTarget.0.Translate"), turnPoint([110, 2, 0], [100, 0, 0], 90), "box B turned around box A");
  });

  test("linkedOffsets needs moveTo and a link path the copy has", () => {
    const base = { operation: "copyObject", fromMap: RECYCLE_VOXEL_MODEL.map, fromList: "ObjectList", objectId: RECYCLE_VOXEL_MODEL.id, toMap: "RaceLevelStage", scenarios: [1], idSeed: "p" };
    const text = (operation: object): string =>
      JSON.stringify({ format: "bnzon", formatVersion: 1, recompVersion: VERSIONS.recompVersion, game: "Donkey Kong Bananza", gameVersion: VERSIONS.gameVersion, tool: "t", name: "t", author: "t", idNamespace: "t/r", map: "RaceLevelStage", scenario: 1, operations: [operation] });
    assert.throws(() => parseBnzon(text({ ...base, linkedOffsets: { "Links.RecycleTarget.0": { X: 1, Y: 0, Z: 0 } } })), /linkedOffsets needs "moveTo"/);
    assert.throws(() => parseBnzon(text({ ...base, moveTo: { X: 0, Y: 0, Z: 0 }, linkedOffsets: { Translate: { X: 1, Y: 0, Z: 0 } } })), /must be a link path/);
    const missing = parseBnzon(text({ ...base, moveTo: { X: 0, Y: 0, Z: 0 }, linkedOffsets: { "Links.SwitchOn.0": { X: 1, Y: 0, Z: 0 } } }));
    assert.throws(() => applyBnzonPatch(missing, romfs), /has no linked object there/);
  });
}

function decompressOrNot(data: Uint8Array, path: string): Uint8Array {
  return path.endsWith(".zs") ? decompressZstd(data) : data;
}
