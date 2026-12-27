/**
 * Checks that what the author chooses in the editor reaches the files that Kongrade Patcher writes, with the user's own
 * game: a material of another world, no decor, and the mood of another level.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";
import { readAamp } from "../../core/formats/aamp/readAamp.ts";
import { writeAamp } from "../../core/formats/aamp/writeAamp.ts";
import type { BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { environmentProfileNames } from "../../core/formats/environmentProfiles.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import type { RomfsReader } from "../../core/game/RomfsReader.ts";
import { installMods } from "../../patcher/install/installMods.ts";
import { ModLibrary } from "../../patcher/library/modLibrary.ts";
import { itemsAt, rootIn, textIn, valueAt } from "../support/bymlQuery.ts";
import { AS_SUBLAYER, examplePackage } from "../support/examplePackage.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { importTo } from "../support/patcherLibrary.ts";

const MODATORY_FOLDER = fileURLToPath(new URL("../../patcher/modatory", import.meta.url));
const MOOD_FILE = "Env/RaceLevel.Nin_Ounce_NVN2.genvb.zs";
/** The material that the island gets in place of its rock. It is in the palette of another world. */
const OTHER_ROCK = "Rock_Type_20";
const OTHER_PALETTE = "2DStage04";

/** A copy of an island of the game, as the editor writes it. */
const ISLAND: JsonObject = {
  operation: "addVoxelPiece",
  scenarios: "all",
  name: "KgIsland_p1",
  partsType: "MapObjDefault",
  position: { X: 70, Y: -64, Z: 27 },
  idSeed: "p1/island",
  comment: "MOD: VoxelFixMapParts, derived from RaceLevelParts04",
  derived: {
    piece: "RaceLevelParts04",
    rotation: { X: 0, Y: 0, Z: 0 },
    scale: { X: 0.75, Y: 0.87, Z: 0.81 },
    cellSize: 1.2,
    materials: { Rock_Type_00: OTHER_ROCK },
    rainfalls: [],
  },
  palette: OTHER_PALETTE,
};

/** Reads an archive of the installed mod: its files, by their path. */
type ReadArchive = (gamePath: string) => ReadonlyMap<string, Uint8Array>;

const testFolder = mkdtempSync(join(tmpdir(), "kongrade-install-"));
after(() => rmSync(testFolder, { recursive: true, force: true }));

/**
 * An install takes twenty seconds, so the tests share this one: a sublayer with the island, and the mood of the forest.
 */
let islandInForest: ReadArchive | undefined;

function installIslandInForest(game: RomfsReader): ReadArchive {
  const environment = { from: "ForestLevel", profile: "forestlevel_f03", kinds: ["baglccr"] };
  return (islandInForest ??= installSublayer("forest", game, { operations: [ISLAND], environment }));
}

function installSublayer(name: string, game: RomfsReader, changes: JsonObject): ReadArchive {
  const library = new ModLibrary(join(testFolder, name), MODATORY_FOLDER);
  importTo(library, examplePackage({ name: "Island", idNamespace: "test/island", ...AS_SUBLAYER, ...changes }));
  const modsFolder = join(testFolder, name, "installed");
  installMods({ mods: library.installPlan(library.readModatory(), { riskyMode: false }), game, versions: null, modsFolder });
  return (gamePath) => readSarc(decompressZstd(readFileSync(join(modsFolder, gamePath)))).files;
}

function installedMap(read: ReadArchive): BymlValue {
  return rootIn(read("StageData/RaceLevelStage.alsarc.zs"), "RaceLevelStage.byml");
}

testOnGame("the ground gets a material of another world, and the map loads its palette", ({ romfs }) => {
  const read = installIslandInForest(romfs);
  const geometry = rootIn(read("Voxel/Geometry/KgIsland_p1.alsarc.zs"), "KgIsland_p1.al__gen__VoxelGeometry.bgyml");
  assert.deepEqual(itemsAt(geometry, "MaterialList").map((material) => valueAt(material, "Name")), [OTHER_ROCK]);

  const pieces = itemsAt(installedMap(read)).flatMap((scenario) => itemsAt(scenario, "VoxelObjList"));
  const palettes = pieces.filter((piece) => textIn(piece, "ModelName") === "PieceMod_KgIsland_p1").map((piece) => textIn(piece, "MaterialPresetKeyName"));
  assert.deepEqual([...new Set(palettes)], [OTHER_PALETTE]);

  const scene = rootIn(
    read("Pack/SceneParam/RaceLevelStageScenario03.pack.zs"),
    "Stage/Component/VoxelMaterialPreset/RaceLevelStage.al__Stage__VoxelMaterialPreset.bgyml",
  );
  assert.match(String(valueAt(scene, `VoxelMaterialPresetList.${OTHER_PALETTE}`)), new RegExp(`/${OTHER_PALETTE}\\.`));
});

testOnGame("without its decor, the ground has an empty list of decor", ({ romfs }) => {
  const pack = "Pack/Actor/PieceMod_KgIsland_p1.pack.zs";
  const decorFile = "PieceMod_KgIsland_p1.al__Actor__ModelClusterUser";
  const bare = installSublayer("bare", romfs, { operations: [{ ...ISLAND, removeActorDecor: true }] })(pack);
  const actor = rootIn(bare, "Actor/PieceMod_KgIsland_p1.al__Actor__ActorParam.bgyml");
  assert.equal(valueAt(actor, "Components.ModelClusterUser"), `Work/Component/ModelClusterUser/${decorFile}.gyml`);
  assert.deepEqual(itemsAt(rootIn(bare, `Component/ModelClusterUser/${decorFile}.bgyml`), "ModelClusterModelSettingsList"), []);
  // With its decor, the ground uses the one of the game: the mod adds no list.
  assert.equal(installIslandInForest(romfs)(pack).has(`Component/ModelClusterUser/${decorFile}.bgyml`), false);
});

testOnGame("the mood of a sublayer is a profile of its own, that only its floor area names", ({ romfs }) => {
  const forest = readSarc(romfs.readFile("Env/ForestLevel.Nin_Ounce_NVN2.genvb.zs")).files;
  const race = readSarc(romfs.readFile(MOOD_FILE)).files;
  const read = installIslandInForest(romfs);
  const moods = read(MOOD_FILE);
  assert.deepEqual(moods.get("kgfloor1101.baglccr"), forest.get("forestlevel_f03.baglccr"));
  // The only file of the game that changes is the list of the profiles.
  const changed = [...race].filter(([name, bytes]) => Buffer.compare(bytes, moods.get(name) ?? new Uint8Array()) !== 0);
  assert.deepEqual(changed.map(([name]) => name), ["racelevel.bgenv"]);

  const profiles = readAamp(moods.get("racelevel.bgenv") ?? new Uint8Array());
  assert.deepEqual(environmentProfileNames(profiles), ["Default", "LevelStart", "KgTunnel", "KgFloor1101"]);
  assert.ok(new TextDecoder("latin1").decode(writeAamp(profiles)).includes("kgfloor1101.baglccr"));

  // One area in each scenario. The exit above the sublayer has the mood of the tunnels. The exit under it is plugged,
  // and has none.
  const areas = itemsAt(installedMap(read)).map((scenario) => itemsAt(scenario, "AreaList"));
  assert.deepEqual(areas.map((list) => countNamed(list, "GraphicsEnvName", "KgFloor1101")), [1, 1, 1]);
  assert.deepEqual(areas.map((list) => countNamed(list, "EnvName", "KgTunnel")), [1, 1, 1]);
});

function countNamed(areas: readonly BymlValue[], field: string, name: string): number {
  return areas.filter((area) => textIn(area, field) === name).length;
}
