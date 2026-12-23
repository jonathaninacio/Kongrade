/**
 * The patcher on the user's real RaceLevelStage map: the change of the first sub-layer validated in game that turns the death
 * area into a slab of 10 (from -102.8 to -92.8) is applied to all three scenarios, and nothing else changes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openStageMap, type GameFileSource } from "../../core/maps/stageMapFile.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

/** The death area of RaceLevelStage (the same object in its three scenarios). */
const RACE_DEATH_AREA_ID = "bf6fee4e-0789-4304-9b28-6e1a3b9ad0b7";

function slabPatch(expectedTranslateY: number, scenarios: "all" | number[] = "all"): string {
  const change = (field: string, expected: number, value: number) => ({
    operation: "setField",
    map: "RaceLevelStage",
    scenarios,
    list: "AreaList",
    objectId: RACE_DEATH_AREA_ID,
    field,
    expected: { $f32: expected },
    value: { $f32: value },
  });
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "Kongrade Editor tests",
    name: "Race death slab",
    author: "tests",
    idNamespace: "tests/race-death-slab",
    map: "RaceLevelStage",
    scenario: 1,
    operations: [change("Translate.Y", expectedTranslateY, -97.8), change("Scale.Y", 50, 1)],
  });
}

const configured = openConfiguredRomfs();

if ("skipReason" in configured) {
  test("the patcher on the real RaceLevelStage map", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("the death area of RaceLevelStage becomes a slab of 10 in all scenarios, nothing else changes", () => {
    const result = applyBnzonPatch(parseBnzon(slabPatch(-342.8)), romfs);
    const stored = result.files.get("StageData/RaceLevelStage.alsarc.zs");
    assert.ok(stored !== undefined);
    const patchedSource: GameFileSource = { readFile: () => decompressZstd(stored), has: (gamePath: string) => gamePath === "StageData/RaceLevelStage.alsarc.zs" };
    const patched = openStageMap(patchedSource, "RaceLevelStage");
    const original = openStageMap(romfs, "RaceLevelStage");
    assert.equal(patched.scenarios.length, 3);
    patched.scenarios.forEach((scenario, index) => {
      const areas = scenario.entries.get("AreaList");
      const originalAreas = original.scenarios[index]?.entries.get("AreaList");
      assert.ok(isBymlArray(areas) && isBymlArray(originalAreas));
      assert.equal(areas.items.length, originalAreas.items.length);
      areas.items.forEach((area, position) => {
        const originalArea = originalAreas.items[position];
        if (isBymlHash(area) && area.entries.get("Id") === RACE_DEATH_AREA_ID) {
          assert.deepEqual(valueAt(area, "Translate.Y"), { $f32: Math.fround(-97.8) });
          assert.deepEqual(valueAt(area, "Scale.Y"), { $f32: 1 });
        } else {
          assert.ok(isDeepStrictEqual(area, originalArea), `scenario ${index}, area ${position} must not change`);
        }
      });
      for (const key of scenario.entries.keys()) {
        if (key !== "AreaList") {
          assert.ok(isDeepStrictEqual(scenario.entries.get(key), original.scenarios[index]?.entries.get(key)), key);
        }
      }
    });
  });

  test("on the real map, a wrong expected value stops the patcher", () => {
    assert.throws(() => applyBnzonPatch(parseBnzon(slabPatch(-300)), romfs), /but the patch expected/);
  });
}

if (!("skipReason" in configured)) {
  const romfs = configured.romfs;

  test("on the real map, only the post-game scenario (3) can be changed", () => {
    const result = applyBnzonPatch(parseBnzon(slabPatch(-342.8, [3])), romfs);
    const stored = result.files.get("StageData/RaceLevelStage.alsarc.zs");
    assert.ok(stored !== undefined);
    const patched = openStageMap({ readFile: () => decompressZstd(stored), has: (gamePath: string) => gamePath === "StageData/RaceLevelStage.alsarc.zs" }, "RaceLevelStage");
    const original = openStageMap(romfs, "RaceLevelStage");
    assert.ok(isDeepStrictEqual(patched.scenarios[0], original.scenarios[0]), "scenario 1 must not change");
    assert.ok(isDeepStrictEqual(patched.scenarios[1], original.scenarios[1]), "scenario 2 must not change");
    assert.ok(!isDeepStrictEqual(patched.scenarios[2], original.scenarios[2]), "scenario 3 must change");
    assert.match(result.report[0] ?? "", /scenario 3\b/);
  });
}
