/** The scenarios that a patch changes, and its versions compared with the installed ones. */

import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { checkCompatibility } from "../../core/bnzon/compatibility.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { decodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { readSarc, writeSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { readInstalledVersions } from "../../core/game/installedVersions.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { readRoot, valueAt } from "../support/bymlQuery.ts";
import { racePatchText } from "../support/madeFiles.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

/** An invented map. The same lamp is in its three scenarios, as in the ones of RaceLevelStage. */
function threeScenarioSource(): GameFileSource {
  const lamp = { Id: "lamp", Height: { $f32: 1 } };
  const root = decodeTaggedValue([{ ObjectList: [lamp] }, { ObjectList: [lamp] }, { ObjectList: [lamp] }], "map");
  if (typeof root === "string" || root.kind !== "array") {
    throw new Error("the test map must be a list");
  }
  const archive = writeSarc(new Map([["Race.byml", writeByml(root, { shareIdenticalNodes: true })]]));
  return { readFile: () => archive, has: (gamePath: string) => gamePath === "StageData/Race.alsarc.zs" };
}

/** A patch of the invented map with three scenarios. */
const patchText = (operations: readonly JsonValue[], changes: JsonObject = {}): string => racePatchText(operations, { map: "Race", ...changes });

function lampHeights(files: ReadonlyMap<string, Uint8Array>): JsonValue[] {
  const stored = files.get("StageData/Race.alsarc.zs");
  assert.ok(stored !== undefined);
  const document = readSarc(decompressZstd(stored)).files.get("Race.byml");
  assert.ok(document !== undefined);
  const root = readRoot(document);
  return [0, 1, 2].map((scenario) => valueAt(root, `${scenario}.ObjectList.0.Height`));
}

const setHeight = (scenarios?: JsonValue): JsonObject => ({
  operation: "setField",
  map: "Race",
  scenarios,
  list: "ObjectList",
  objectId: "lamp",
  field: "Height",
  expected: { $f32: 1 },
  value: { $f32: 5 },
});

test("an operation can change only the post-game scenario (number 3)", () => {
  const result = applyBnzonPatch(parseBnzon(patchText([setHeight([3])])), threeScenarioSource());
  assert.deepEqual(lampHeights(result.files), [{ $f32: 1 }, { $f32: 1 }, { $f32: 5 }]);
  assert.match(result.report[0] ?? "", /scenario 3\b/);
});

test("without a scenario list, an operation changes all scenarios", () => {
  const result = applyBnzonPatch(parseBnzon(patchText([setHeight()])), threeScenarioSource());
  assert.deepEqual(lampHeights(result.files), [{ $f32: 5 }, { $f32: 5 }, { $f32: 5 }]);
});

test("the patch can list its scenarios once: the operations that name none follow, the first is the one the editor opens", () => {
  const listed = parseBnzon(patchText([setHeight()], { scenario: [3, 1] }));
  assert.deepEqual([listed.scenario, listed.scenarios], [3, [1, 3]]);
  assert.deepEqual(lampHeights(applyBnzonPatch(listed, threeScenarioSource()).files), [{ $f32: 5 }, { $f32: 1 }, { $f32: 5 }]);
  const own = parseBnzon(patchText([setHeight([2])], { scenario: [3, 1] }));
  assert.deepEqual(lampHeights(applyBnzonPatch(own, threeScenarioSource()).files), [{ $f32: 1 }, { $f32: 5 }, { $f32: 1 }]);
  for (const scenario of [[], [0], [1, 1], ["3"], [100], "all"]) {
    assert.throws(() => parseBnzon(patchText([], { scenario })), /patch\.scenario must be a scenario's number/);
  }
});

test("a scenario number that the map does not have stops the patcher", () => {
  assert.throws(
    () => applyBnzonPatch(parseBnzon(patchText([setHeight([4])])), threeScenarioSource()),
    /has 3 scenario\(s\); scenario 4 does not exist/,
  );
});

test("wrong scenario lists are refused when the patch is read", () => {
  for (const wrong of [[], [0], [1, 1], ["3"], "some"]) {
    assert.throws(() => parseBnzon(patchText([setHeight(wrong)])), /scenarios/, JSON.stringify(wrong));
  }
});

test("a patch must say which recomp version it was made with", () => {
  const withoutRecomp = patchText([], { recompVersion: undefined });
  assert.throws(() => parseBnzon(withoutRecomp), /patch\.recompVersion/);
});

test("matching versions give no warning", () => {
  const patch = parseBnzon(patchText([]));
  const report = checkCompatibility(patch, { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" });
  assert.deepEqual(report.warnings, []);
  assert.equal(report.failureHint, "");
});

test("different or unknown versions give warnings, not a refusal", () => {
  const patch = parseBnzon(patchText([setHeight([3])]));
  const installed = { recompVersion: "0.6.0+abcdef0", gameVersion: null };
  const report = checkCompatibility(patch, installed);
  assert.equal(report.warnings.length, 2);
  assert.match(report.warnings[0] ?? "", /made for the recomp 0\.5\.1\+44ba6b1, but the recomp 0\.6\.0\+abcdef0/);
  assert.match(report.warnings[1] ?? "", /installed the game version is unknown/);
  const result = applyBnzonPatch(patch, threeScenarioSource(), installed);
  assert.equal(result.warnings.length, 2, "the patch is still applied, with its warnings");
});

test("when a patch fails, its error recalls the version difference", () => {
  const patch = parseBnzon(patchText([setHeight([4])]));
  assert.throws(
    () => applyBnzonPatch(patch, threeScenarioSource(), { recompVersion: "9.9.9", gameVersion: "3.2.0" }),
    /scenario 4 does not exist.*Versions differ.*recomp 9\.9\.9/,
  );
});

test("the installed versions are read from the recomp's record, or are unknown", (context) => {
  const folder = temporaryFolder(context);
  assert.deepEqual(readInstalledVersions(folder), { recompVersion: null, gameVersion: null });
  writeFileSync(join(folder, "dkb-install.json"), JSON.stringify({ release: "0.5.1+44ba6b1", game: "dkb458752" }));
  assert.deepEqual(readInstalledVersions(folder), { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" });
  writeFileSync(join(folder, "dkb-install.json"), "{ broken");
  assert.deepEqual(readInstalledVersions(folder), { recompVersion: null, gameVersion: null });
});
