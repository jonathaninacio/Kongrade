/**
 * Water blocks of Create, exported (editor/viewer/modExport.ts `waterOperations`) and applied by the patcher to the real
 * rhinodrome: each a copy of the game's swim zone of its type (`WATER_ZONES`: their Material 0, 1, 2) where Create shows
 * it, of its size, and a copy of the game's water surface of its look (`WATER_SURFACES`) on its top, with the preload
 * lines that surface needs. The zone and surface recipe is proved in game, and so is the block.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { newGameLayer, newWaterBlock, withModInfo, withPlacement, withWater, WATER_LOOKS, WATER_TYPES, type ModDocument } from "../../editor/viewer/modDocument.ts";
import { modPatch, WATER_SURFACES } from "../../editor/viewer/modExport.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO = { name: "Water", layerCount: 1, sublayerNames: [] as string[], author: "Test", version: "1.0", description: "Pools.", contact: "", website: null, releaseNotes: null };

/** A list of the rhinodrome's scenario 1 after the patch. */
function raceList(files: ReadonlyMap<string, Uint8Array>, list: string): Record<string, TaggedJson>[] {
  const stored = files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined, "the rhinodrome is written");
  const root = readByml(readSarc(decompressZstd(stored)).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
  assert.ok(root !== null);
  const items = valueAt(root, `0.${list}`);
  assert.ok(Array.isArray(items));
  return items.filter((item): item is Record<string, TaggedJson> => typeof item === "object" && item !== null && !Array.isArray(item));
}

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("Water blocks in the real rhinodrome", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  test("each Water block is a swim zone of its type and a water surface of its look in the real rhinodrome, with its preload lines", () => {
    // One block per look, the types in turn: every zone and every surface of the recipe.
    let mod: ModDocument = withModInfo(newGameLayer("RaceLevelStage", 1, null), INFO);
    WATER_LOOKS.forEach((look, index) => {
      mod = withPlacement(mod, { ...newWaterBlock([index * 50, 30, 0]), rotation: [0, 30, 0] });
      const id = mod.placements.at(-1)?.id ?? "";
      mod = withWater(mod, id, { type: WATER_TYPES[index % WATER_TYPES.length] ?? "normal", look });
    });
    const exported = modPatch(mod, () => undefined, VERSIONS);
    assert.deepEqual(exported.pending, [], "nothing of the blocks is left out");
    const result = applyBnzonPatch(parseBnzon(exported.text), romfs);
    const zones = raceList(result.files, "AreaList").filter((area) => String(area["comment"] ?? "").includes("(swim zone"));
    assert.deepEqual(
      zones.map((zone) => [zone["UnitConfigName"] === "WaterAreaCube" || zone["UnitConfigName"] === "WaterArea_Area", (zone["Material"] as { $i32: number } | undefined)?.$i32]),
      WATER_LOOKS.map((_, index) => [true, index % WATER_TYPES.length]),
      "a zone of each block, of its type's Material",
    );
    const surfaces = raceList(result.files, "ObjectList").filter((object) => String(object["comment"] ?? "").includes("(water surface"));
    assert.deepEqual(
      surfaces.map((surface) => surface["UnitConfigName"]),
      WATER_LOOKS.map((look) => WATER_SURFACES[look].unit),
      "a surface of each block, of its look",
    );
    const preloadFile = [...result.files.keys()].find((path) => path.includes("PreLoadList/RaceLevelStage"));
    assert.ok(preloadFile !== undefined, "the preload list is written");
    const stored = result.files.get(preloadFile) ?? new Uint8Array();
    const preloadText = Buffer.from(preloadFile.endsWith(".zs") ? decompressZstd(stored) : stored).toString("latin1");
    for (const look of WATER_LOOKS) {
      for (const line of WATER_SURFACES[look].preload) {
        assert.ok(preloadText.includes(line), `${look}: ${line}`);
      }
    }
  });
}
