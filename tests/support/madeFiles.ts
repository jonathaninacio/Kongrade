/**
 * The files of the game that the patcher makes, for the tests that read them after an install.
 */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { readResourceSizeTable, type ResourceSizeTable } from "../../core/formats/resourceSizeTable.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { RomfsReader } from "../../core/game/RomfsReader.ts";
import { itemsAt, readRoot, rootIn, valueAt } from "./bymlQuery.ts";
import { objectAt, objectsAt } from "./jsonQuery.ts";

type MadeFiles = Pick<PatchResult, "files">;

const RACE_MAP = "StageData/RaceLevelStage.alsarc.zs";
const SAVE_LIST = "GameData/GameDataList.Product.320.byml.zs";

/** A patch of the rhinodrome with these operations. `changes` are fields of its header with other values. */
export function racePatchText(operations: readonly JsonValue[], changes: JsonObject = {}): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name: "test",
    author: "test",
    idNamespace: "test/patch",
    map: "RaceLevelStage",
    scenario: 1,
    operations,
    ...changes,
  });
}

/** What the patcher makes from a patch of the rhinodrome with these operations. */
export function installedOnRace(operations: readonly JsonValue[], romfs: RomfsReader): PatchResult {
  return applyBnzonPatch(parseBnzon(racePatchText(operations)), romfs);
}

/** A file made by the patcher, uncompressed. The test fails when there is none. */
export function madeFile({ files }: MadeFiles, path: string): Uint8Array {
  const stored = files.get(path);
  assert.ok(stored !== undefined, `no file "${path}"`);
  return path.endsWith(".zs") ? decompressZstd(stored) : stored;
}

/** The map of the rhinodrome that the patcher made. */
export function madeRaceMap(made: MadeFiles): BymlValue {
  return raceMapIn(madeFile(made, RACE_MAP));
}

/** The map of the rhinodrome of the game. */
export function gameRaceMap(romfs: RomfsReader): BymlValue {
  return raceMapIn(romfs.readFile(RACE_MAP));
}

function raceMapIn(archive: Uint8Array): BymlValue {
  return rootIn(readSarc(archive).files, "RaceLevelStage.byml");
}

/** The objects of the first scenario of a map, as a patch writes them. */
export function objectsOfFirstScenario(map: BymlValue): readonly JsonObject[] {
  return objectsAt(valueAt(map, "0.ObjectList"));
}

/** The objects of all the scenarios of a map, as a patch writes them. */
export function objectsOfAllScenarios(map: BymlValue): readonly JsonObject[] {
  return itemsAt(map).flatMap((_, scenario) => objectsAt(valueAt(map, `${scenario}.ObjectList`)));
}

/** The list of what the game saves, before and after the install. */
export function saveLists(romfs: RomfsReader, made: MadeFiles): { readonly before: BymlValue; readonly after: BymlValue } {
  return { before: readRoot(romfs.readFile(SAVE_LIST)), after: readRoot(madeFile(made, SAVE_LIST)) };
}

/** The settings that a file of the game holds, or a part of them. The test fails when there is no file. */
export function settingIn(data: Uint8Array | undefined, ...path: readonly string[]): JsonObject {
  return objectAt(encodeTaggedValue(readRoot(data)), ...path);
}

/** The paths of the made files that are in a folder of the game. */
export function madePathsIn({ files }: MadeFiles, folder: string): string[] {
  return [...files.keys()].filter((path) => path.startsWith(`${folder}/`));
}

/** The bananas that the game lists for the rhinodrome. */
export function madeBananaList(made: MadeFiles): readonly JsonObject[] {
  const list = readSarc(madeFile(made, "BananamondInfoList.alsarc.zs")).files.get("Race.ss__BananamondInfoList.bgyml");
  return objectsAt(settingIn(list), "Bananamond");
}

/** The room in memory that the made table gives to each file. */
export function madeSizeTable(made: MadeFiles): ResourceSizeTable {
  return readResourceSizeTable(madeFile(made, "System/Resource/ResourceSizeTable.Product.rsizetable.zs"));
}

/** Checks that the three scenarios of the rhinodrome load these files, once each. */
export function assertPreloadedOnce(made: MadeFiles, lines: readonly string[]): void {
  for (const scenario of [1, 2, 3]) {
    const preloaded = itemsAt(readRoot(madeFile(made, `SystemData/PreLoadList/RaceLevelStage_${scenario}.byml.zs`)));
    for (const line of lines) {
      assert.equal(preloaded.filter((item) => item === line).length, 1, `scenario ${scenario}: ${line}`);
    }
  }
}
