/** The Water blocks, exported and installed on the real map of the Rhinodrome. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { isJsonObject, type JsonValue } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { newWaterBlock, WATER_LOOKS, WATER_TYPES, withWater } from "../../editor/viewer/blocks/waterBlock.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { type ModInfo, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../editor/viewer/export/modPatch.ts";
import { WATER_SURFACES } from "../../editor/viewer/export/waterOperations.ts";
import { rootIn, valueAt } from "../support/bymlQuery.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { jsonNumberAt } from "../support/jsonQuery.ts";

const VERSIONS = { recompVersion: "0.5.1+44ba6b1", gameVersion: "3.2.0" };
const INFO: ModInfo = {
  name: "Water",
  layerCount: 1,
  sublayerNames: [],
  author: "Test",
  version: "1.0",
  description: "Pools.",
  contact: "",
  website: null,
  releaseNotes: null,
};

/** A list of scenario 1 of the Rhinodrome, after the patch. */
function raceList(files: ReadonlyMap<string, Uint8Array>, list: string): Record<string, JsonValue>[] {
  const stored = files.get("StageData/RaceLevelStage.alsarc.zs");
  assert.ok(stored !== undefined, "the rhinodrome is written");
  const root = rootIn(readSarc(decompressZstd(stored)).files, "RaceLevelStage.byml");
  const items = valueAt(root, `0.${list}`);
  assert.ok(Array.isArray(items));
  return items.filter((item): item is Record<string, JsonValue> => isJsonObject(item));
}

testsOnGame("Water blocks in the real rhinodrome", ({ romfs }) => {
  test("each Water block is a swim zone of its type and a water surface of its look in the real rhinodrome, with its preload lines", () => {
    // One block for each look, with each type in turn. So all the zones and all the surfaces of the recipe are
    // made.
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
      zones.map((zone) => [
        zone["UnitConfigName"] === "WaterAreaCube" || zone["UnitConfigName"] === "WaterArea_Area",
        jsonNumberAt(zone, "Material"),
      ]),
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
});
