/**
 * A piece's palette ("palette" of addVoxelPiece) applied to the real rhinodrome: the key the scene
 * already gives the preset is reused, a missing one is added under the preset's name (shared by every piece that
 * chooses it), and a scene is never given more than PALETTE_LIMIT keys (13 crash the game at loading, proven in game).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { presetOfReference } from "../../core/voxel/voxelMaterials.ts";
import { PALETTE_LIMIT } from "../../core/voxel/voxelMaterialTypes.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const SCENE_PACK = "Pack/SceneParam/RaceLevelStageScenario03.pack.zs";
const PALETTE_MEMBER = "Stage/Component/VoxelMaterialPreset/RaceLevelStage.al__Stage__VoxelMaterialPreset.bgyml";

/** A box piece of rock in scenario 3 of the rhinodrome, taking its materials from `palette`. */
function piece(index: number, palette: string | undefined): object {
  return {
    operation: "addVoxelPiece",
    map: "RaceLevelStage",
    scenarios: [3],
    name: `KgPaletteTest_${index}`,
    partsType: "MapObjDefault",
    baseActor: "RaceLevelParts05",
    position: { X: 260 + index * 4, Y: -22, Z: 130 },
    idSeed: `palette-test/${index}`,
    shapes: [{ shape: "box", minimum: { X: -1, Y: 0, Z: -1 }, maximum: { X: 1, Y: 3, Z: 1 }, material: "Rock_Type_00" }],
    ...(palette === undefined ? {} : { palette }),
  };
}

function patchOf(operations: object[]): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name: "Palettes",
    author: "test",
    idNamespace: "test/palettes",
    map: "RaceLevelStage",
    scenario: 3,
    operations,
  });
}

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("palettes in the real rhinodrome", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;

  /** The scene's palette list (key → preset) and each new piece's key, after the patch. */
  function applied(operations: object[]): { keys: Map<string, string | null>; pieceKeys: Map<string, unknown> } {
    const result = applyBnzonPatch(parseBnzon(patchOf(operations)), romfs);
    const pack = result.files.get(SCENE_PACK);
    const member = pack === undefined ? undefined : readSarc(decompressZstd(pack)).files.get(PALETTE_MEMBER);
    const original = readSarc(romfs.readFile(SCENE_PACK)).files.get(PALETTE_MEMBER);
    const root = readByml(member ?? original ?? new Uint8Array()).root;
    const list = root !== null && isBymlHash(root) ? root.entries.get("VoxelMaterialPresetList") : undefined;
    assert.ok(isBymlHash(list));
    const keys = new Map([...list.entries].map(([key, reference]) => [key, presetOfReference(reference)]));
    const stage = result.files.get("StageData/RaceLevelStage.alsarc.zs");
    assert.ok(stage !== undefined);
    const map = readByml(readSarc(decompressZstd(stage)).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    const pieceKeys = new Map<string, unknown>();
    const scenarios = map !== null && map.kind === "array" ? map.items : [];
    const scenario = scenarios[2];
    const voxels = isBymlHash(scenario) ? scenario.entries.get("VoxelObjList") : undefined;
    for (const entry of voxels !== undefined && isBymlArray(voxels) ? voxels.items : []) {
      // The new piece's entry keeps the name it was given in its comment ("MOD: voxel piece <name>").
      const comment = isBymlHash(entry) ? entry.entries.get("comment") : undefined;
      const name = typeof comment === "string" ? /KgPaletteTest_\d+$/.exec(comment)?.[0] : undefined;
      if (isBymlHash(entry) && name !== undefined) {
        pieceKeys.set(name, entry.entries.get("MaterialPresetKeyName"));
      }
    }
    return { keys, pieceKeys };
  }

  test("a palette the scene lacks is added under the preset's name, once for every piece that chooses it", () => {
    const { keys, pieceKeys } = applied([piece(1, "MeltLevel00"), piece(2, "MeltLevel00")]);
    assert.equal(keys.get("MeltLevel00"), "MeltLevel00");
    assert.equal(keys.size, 4, "the rhinodrome's 3 keys and the added one");
    assert.equal(pieceKeys.get("KgPaletteTest_1"), "MeltLevel00");
    assert.equal(pieceKeys.get("KgPaletteTest_2"), "MeltLevel00");
  });

  test("a palette the scene already has keeps its key, and nothing is added", () => {
    const { keys, pieceKeys } = applied([piece(1, "ChallengeCourse00"), piece(2, undefined)]);
    assert.equal(keys.size, 3);
    assert.equal(pieceKeys.get("KgPaletteTest_1"), "Challenge");
    assert.notEqual(pieceKeys.get("KgPaletteTest_2"), undefined, "without a palette, the model's key stays");
  });

  test(`a scene is never given more than ${PALETTE_LIMIT} palettes`, () => {
    const presets = ["MeltLevel00", "IceLevel00", "ForestLevel00", "DesertLevel00", "CityLevelStage", "CoreLevel00", "BranchLevel00", "StormLevel00", "WildLevel00", "LakeLevel00"];
    const nine = presets.slice(0, PALETTE_LIMIT - 3).map((preset, index) => piece(index, preset));
    assert.equal(applied(nine).keys.size, PALETTE_LIMIT);
    const ten = presets.map((preset, index) => piece(index, preset));
    assert.throws(() => applied(ten), /would hold 13 palettes .* crashes at loading past 12/);
  });

  test("an unknown palette is refused, and a palette name is checked when the patch is read", () => {
    assert.throws(() => applied([piece(1, "NoSuchPreset00")]), /has no palette "NoSuchPreset00"/);
    assert.throws(() => parseBnzon(patchOf([piece(1, "../Melt")])), /palette must be the name of a game palette/);
  });
}
