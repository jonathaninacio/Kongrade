/**
 * The editor's material window through the patcher (a feature of the editor must hold once the
 * patcher installs it): a sublayer mod's island whose rock is a material of another world (Rock178, Rock_Type_20 of
 * 2DStage04) is installed with the mandatory mod as Kongrade Patcher does; the mods folder then holds the island's
 * geometry in that slot, its entry naming that palette, and the rhinodrome's palette list giving that key.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash } from "../../core/formats/byml/bymlTypes.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { readAamp, writeAamp } from "../../core/formats/aamp.ts";
import { environmentProfileNames } from "../../core/formats/environmentProfiles.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { presetOfReference } from "../../core/voxel/voxelMaterials.ts";
import { installMods } from "../../patcher/installMods.ts";
import { ModLibrary } from "../../patcher/modLibrary.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const MANDATORY = fileURLToPath(new URL("../../patcher/modatory", import.meta.url));
const example = readBnzmap(readFileSync(fileURLToPath(new URL("../../examples/race-test-plateau.bnzmap", import.meta.url))));

/** The island as the editor exports it (RaceLevelParts04, rock → Rock_Type_20). */
const ISLAND = {
  operation: "addVoxelPiece",
  scenarios: "all",
  name: "KgIsland_p1",
  partsType: "MapObjDefault",
  position: { X: 70, Y: -64, Z: 27 },
  idSeed: "p1/island-palette-test",
  comment: "MOD: VoxelFixMapParts, derived from RaceLevelParts04",
  derived: {
    piece: "RaceLevelParts04",
    rotation: { X: 0, Y: 0, Z: 0 },
    scale: { X: 0.75, Y: 0.87, Z: 0.81 },
    cellSize: 1.2,
    materials: { Rock_Type_00: "Rock_Type_20" },
    rainfalls: [],
  },
  palette: "2DStage04",
};

const configured = openConfiguredRomfs();

/** The mods folder Kongrade Patcher writes for a sublayer mod holding `operations`, read back file by file. */
function installed(operations: object[], work: (read: (file: string) => ReadonlyMap<string, Uint8Array>) => void, extra: object = {}): void {
  if ("skipReason" in configured) {
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "kongrade-install-check-"));
  try {
    const header = JSON.parse(example.patchText) as Record<string, unknown>;
    delete header["map"];
    delete header["scenario"];
    const patch = {
      ...header,
      name: "Island",
      idNamespace: "test/island",
      kind: "sublayer",
      arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
      exit: { position: { X: 0, Y: -40, Z: 0 }, direction: 0, radius: 15 },
      operations,
      ...extra,
    };
    const library = new ModLibrary(folder, MANDATORY);
    library.importPackage(writeBnzmap(JSON.stringify(patch), example.assets), "island.bnzmap");
    installMods(library.installPlan(library.readModatory()).items, configured.romfs, null, join(folder, "mods"));
    work((file) => readSarc(decompressZstd(readFileSync(join(folder, "mods", file)))).files);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test("the World mood's decor taken away reaches the installed mods folder: the island's actor has an empty decor list", { skip: "skipReason" in configured ? configured.skipReason : false }, () => {
  installed([{ ...ISLAND, removeActorDecor: true }], (read) => {
    const pack = read("Pack/Actor/PieceMod_KgIsland_p1.pack.zs");
    const actor = readByml(pack.get("Actor/PieceMod_KgIsland_p1.al__Actor__ActorParam.bgyml") ?? new Uint8Array()).root ?? undefined;
    const components = isBymlHash(actor) ? actor.entries.get("Components") : undefined;
    assert.ok(isBymlHash(components));
    assert.equal(components.entries.get("ModelClusterUser"), "Work/Component/ModelClusterUser/PieceMod_KgIsland_p1.al__Actor__ModelClusterUser.gyml");
    const decor = readByml(pack.get("Component/ModelClusterUser/PieceMod_KgIsland_p1.al__Actor__ModelClusterUser.bgyml") ?? new Uint8Array()).root ?? undefined;
    const list = isBymlHash(decor) ? decor.entries.get("ModelClusterModelSettingsList") : undefined;
    assert.ok(isBymlArray(list));
    assert.equal(list.items.length, 0);
  });
  // Kept (no World mood choice): the actor's own decor, no component of the piece's own.
  installed([ISLAND], (read) => {
    const pack = read("Pack/Actor/PieceMod_KgIsland_p1.pack.zs");
    assert.equal(pack.has("Component/ModelClusterUser/PieceMod_KgIsland_p1.al__Actor__ModelClusterUser.bgyml"), false);
  });
});

test("a material of another world, chosen in the editor, reaches the installed mods folder", { skip: "skipReason" in configured ? configured.skipReason : false }, () => {
  if ("skipReason" in configured) {
    return;
  }
  const folder = mkdtempSync(join(tmpdir(), "kongrade-palette-install-"));
  try {
    const header = JSON.parse(example.patchText) as Record<string, unknown>;
    delete header["map"];
    delete header["scenario"];
    const patch = {
      ...header,
      name: "Island",
      idNamespace: "test/island",
      kind: "sublayer",
      arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
      exit: { position: { X: 0, Y: -40, Z: 0 }, direction: 0, radius: 15 },
      operations: [ISLAND],
    };
    const library = new ModLibrary(folder, MANDATORY);
    library.importPackage(writeBnzmap(JSON.stringify(patch), example.assets), "island.bnzmap");
    const plan = library.installPlan(library.readModatory());
    installMods(plan.items, configured.romfs, null, join(folder, "mods"));
    const read = (file: string): ReadonlyMap<string, Uint8Array> => readSarc(decompressZstd(readFileSync(join(folder, "mods", file)))).files;

    // The island's geometry: one material, the slot chosen.
    const geometry = read("Voxel/Geometry/KgIsland_p1.alsarc.zs").get("KgIsland_p1.al__gen__VoxelGeometry.bgyml");
    const geometryRoot = readByml(geometry ?? new Uint8Array()).root ?? undefined;
    const materials = isBymlHash(geometryRoot) ? geometryRoot.entries.get("MaterialList") : undefined;
    assert.ok(isBymlArray(materials));
    assert.deepEqual(materials.items.map((item) => (isBymlHash(item) ? item.entries.get("Name") : null)), ["Rock_Type_20"]);

    // Its entry names the palette's key, and the scene where the sublayer is placed gives that key the palette.
    const stage = readByml(read("StageData/RaceLevelStage.alsarc.zs").get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    const keys = new Set<unknown>();
    for (const scenario of stage !== null && isBymlArray(stage) ? stage.items : []) {
      const list = isBymlHash(scenario) ? scenario.entries.get("VoxelObjList") : undefined;
      for (const entry of list !== undefined && isBymlArray(list) ? list.items : []) {
        if (isBymlHash(entry) && entry.entries.get("ModelName") === "PieceMod_KgIsland_p1") {
          keys.add(entry.entries.get("MaterialPresetKeyName"));
        }
      }
    }
    assert.deepEqual([...keys], ["2DStage04"]);
    const scene = read("Pack/SceneParam/RaceLevelStageScenario03.pack.zs").get("Stage/Component/VoxelMaterialPreset/RaceLevelStage.al__Stage__VoxelMaterialPreset.bgyml");
    const sceneRoot = readByml(scene ?? new Uint8Array()).root ?? undefined;
    const presets = isBymlHash(sceneRoot) ? sceneRoot.entries.get("VoxelMaterialPresetList") : undefined;
    assert.ok(isBymlHash(presets));
    assert.equal(presetOfReference(presets.entries.get("2DStage04")), "2DStage04");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("a sublayer's own mood reaches the installed mods folder: a profile of its own, Default with the borrowed files, named by its floor area alone", { skip: "skipReason" in configured ? configured.skipReason : false }, () => {
  if ("skipReason" in configured) {
    return;
  }
  const forest = readSarc(configured.romfs.readFile("Env/ForestLevel.Nin_Ounce_NVN2.genvb.zs")).files;
  const race = readSarc(configured.romfs.readFile("Env/RaceLevel.Nin_Ounce_NVN2.genvb.zs")).files;
  installed(
    [ISLAND],
    (read) => {
      const environment = read("Env/RaceLevel.Nin_Ounce_NVN2.genvb.zs");
      assert.deepEqual(environment.get("kgfloor1101.baglccr"), forest.get("forestlevel_f03.baglccr"), "the borrowed colours, under the profile's own name");
      for (const name of race.keys()) {
        assert.deepEqual(environment.get(name), name === "racelevel.bgenv" ? environment.get(name) : race.get(name), `${name} is kept`);
      }
      const list = readAamp(environment.get("racelevel.bgenv") ?? new Uint8Array());
      assert.deepEqual(environmentProfileNames(list), ["Default", "LevelStart", "KgTunnel", "KgFloor1101"]);
      const files = (profile: string): string[] => {
        const text = new TextDecoder("latin1").decode(writeAamp(list));
        return text.includes(profile) ? [] : [profile];
      };
      assert.deepEqual(files("kgfloor1101.baglccr"), [], "the new profile names its colours file");
      const root = readByml(read("StageData/RaceLevelStage.alsarc.zs").get("RaceLevelStage.byml") ?? new Uint8Array()).root ?? undefined;
      const scenarios = isBymlArray(root) ? root.items : [];
      const areasOf = (field: string, name: string): number[] =>
        scenarios.map((scenario) => {
          const list = isBymlHash(scenario) ? scenario.entries.get("AreaList") : undefined;
          return isBymlArray(list) ? list.items.filter((area) => isBymlHash(area) && area.entries.get(field) === name).length : 0;
        });
      assert.deepEqual(areasOf("GraphicsEnvName", "KgFloor1101"), [1, 1, 1], "in each scenario, the sublayer's floor area alone names its profile");
      assert.deepEqual(areasOf("EnvName", "KgTunnel"), [1, 1, 1], "in each, the open exit above the sublayer has the tunnels' mood; the sublayer's own exit, plugged, has none");
    },
    { environment: { from: "ForestLevel", profile: "forestlevel_f03", kinds: ["baglccr"] } },
  );
});
