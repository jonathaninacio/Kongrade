/** The voxel pieces that the patcher adds to the map of the Rhinodrome: their files, their actor and their place. */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readResourceSizeTable, roomOf, writeResourceSizeTable } from "../../core/formats/resourceSizeTable.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { RESOURCE_SIZE_TABLE_PATH } from "../../core/patcher/resourceSizes.ts";
import { buildPieceGameFiles } from "../../core/voxel/files/voxelPieceFiles.ts";
import { itemsAt, readRoot, valueAt } from "../support/bymlQuery.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { jsonAt } from "../support/jsonQuery.ts";
import { installedOnRace, madeFile, madeRaceMap, settingIn } from "../support/madeFiles.ts";
import { boxOfRock, lastPieceIn } from "../support/pieceOperations.ts";

const PLATEAU_TEXT = readFileSync(new URL("../mods/race-test-plateau.bnzon", import.meta.url), "utf-8");

/** The files that the plateau needs in the game. */
const PLATEAU_FILES = [
  "ObjectData/Voxel/BnzTestPlateau.alsarc.zs",
  "Pack/Actor/PieceMod_BnzTestPlateau.pack.zs",
  // The places that its new files need when the map is loaded again.
  "RSDB/HeapSize.Product.200.rstbl.byml.zs",
  "StageData/RaceLevelStage.alsarc.zs",
  "System/Resource/ResourceSizeTable.Product.rsizetable.zs",
  "SystemData/PreLoadList/RaceLevelStage_1.byml.zs",
  "SystemData/PreLoadList/RaceLevelStage_2.byml.zs",
  "SystemData/PreLoadList/RaceLevelStage_3.byml.zs",
  "Voxel/Geometry/BnzTestPlateau.alsarc.zs",
];
/** The new files, and what the game reads in the new pack: each has its own line in the size table. */
const NEW_RESOURCES = [
  "ObjectData/Voxel/BnzTestPlateau.alsarc",
  "Voxel/Geometry/BnzTestPlateau.alsarc",
  "Pack/Actor/PieceMod_BnzTestPlateau.pack",
  "Actor/PieceMod_BnzTestPlateau.al__Actor__ActorParam.bgyml",
  "Component/VoxelParts/PieceMod_BnzTestPlateau.al__Actor__VoxelPartsParam.bgyml",
];

test("the plateau of the test mods is a cylinder of rock", () => {
  const [plateau] = parseBnzon(PLATEAU_TEXT).operations;
  assert.ok(plateau?.operation === "addVoxelPiece" && plateau.source.kind === "shapes");
  assert.equal(plateau.source.shapes[0]?.material, "Rock_Type_00");
});

testOnGame("the resource size table of the game is written back with the same bytes", ({ romfs }) => {
  const bytes = romfs.readFile(RESOURCE_SIZE_TABLE_PATH);
  assert.deepEqual(writeResourceSizeTable(readResourceSizeTable(bytes)), bytes);
});

testsOnGame("the plateau of the test mods, in the Rhinodrome", ({ romfs }) => {
  const made = applyBnzonPatch(parseBnzon(PLATEAU_TEXT), romfs);

  test("the plateau comes with every file that the game needs", () => {
    assert.deepEqual([...made.files.keys()].sort(), PLATEAU_FILES);
  });

  test("the plateau is on the map in every scenario, with its own actor", () => {
    const map = madeRaceMap(made);
    for (const scenario of itemsAt(map).keys()) {
      const last = itemsAt(map, `${scenario}.VoxelObjList`).at(-1);
      assert.ok(last !== undefined);
      assert.equal(valueAt(last, "UnitConfigName"), "PieceMod_BnzTestPlateau");
      assert.deepEqual(valueAt(last, "Translate.Y"), { $f32: -115 });
    }
  });

  test("each preload list names the actor and the geometry of the plateau", () => {
    for (const scenario of [1, 2, 3]) {
      const entries = itemsAt(readRoot(madeFile(made, `SystemData/PreLoadList/RaceLevelStage_${scenario}.byml.zs`)));
      assert.ok(entries.includes("Pack/Actor/PieceMod_BnzTestPlateau.pack"));
      assert.ok(entries.includes("Voxel/Geometry/BnzTestPlateau.alsarc"));
    }
  });

  test("the actor of the plateau has its own settings and a visibility box of the game", () => {
    const pack = readSarc(madeFile(made, "Pack/Actor/PieceMod_BnzTestPlateau.pack.zs")).files;
    assert.ok(pack.has("Actor/PieceMod_BnzTestPlateau.al__Actor__ActorParam.bgyml"));
    assert.ok(pack.has("Component/VoxelParts/PieceMod_BnzTestPlateau.al__Actor__VoxelPartsParam.bgyml"));
    assert.ok(pack.has("Component/Clipping/ForestLevelParts088.al__Actor__ClippingParam.bgyml"));
  });

  test("the size table has room for each new file, and never less room than before", () => {
    const table = readResourceSizeTable(madeFile(made, RESOURCE_SIZE_TABLE_PATH));
    const gameTable = readResourceSizeTable(romfs.readFile(RESOURCE_SIZE_TABLE_PATH));
    for (const resource of NEW_RESOURCES) {
      assert.ok((roomOf(table, resource) ?? 0) > 0, `${resource} has room`);
    }
    for (const path of PLATEAU_FILES.filter((path) => path !== RESOURCE_SIZE_TABLE_PATH)) {
      const resource = path.replace(/\.zs$/, "");
      const room = roomOf(table, resource) ?? Infinity;
      assert.ok(room >= madeFile(made, path).length, `${path} fits in ${room} bytes`);
      assert.ok(room >= (roomOf(gameTable, resource) ?? 0), `${path} keeps the room it had`);
    }
  });
});

testOnGame("a game rock whose visibility box is the shared one keeps it", ({ romfs }) => {
  const base = "LevelCommonParts09";
  const archives = {
    geometryArchive: romfs.readFile(`Voxel/Geometry/${base}.alsarc.zs`),
    voxelDataArchive: romfs.readFile(`ObjectData/Voxel/${base}.alsarc.zs`),
    aabbMin: [0, 0, 0],
    aabbMax: [10, 10, 10],
  } as const;
  const rock = { name: "BnzTestRock", archives, partsType: "Default", baseActor: base, isDerived: true, removeActorDecor: false };
  const pack = readSarc(buildPieceGameFiles(romfs, rock).files.get("Pack/Actor/PieceMod_BnzTestRock.pack.zs") ?? new Uint8Array()).files;
  assert.ok(pack.has("Component/Clipping/VoxelActor.al__Actor__ClippingParam.bgyml"));
  const actor = settingIn(pack.get("Actor/PieceMod_BnzTestRock.al__Actor__ActorParam.bgyml"));
  assert.equal(actor["$parent"], `Work/Actor/${base}.al__Actor__ActorParam.gyml`);
  assert.equal(jsonAt(actor, "Components", "Clipping"), undefined);
});

testOnGame("a piece can take the actor of a game piece that breaks, and goes into the list of the objects", ({ romfs }) => {
  const breaking = { map: "IntervalDesertMeltStage", objectId: "a85f569d-b240-40f2-b23d-c2f3ab4b15c2" };
  const made = installedOnRace([boxOfRock("BnzTestBreakingBlock", { objectModel: breaking })], romfs);
  const piece = lastPieceIn(made, "ObjectList");
  assert.equal(valueAt(piece, "UnitConfigName"), "PieceMod_BnzTestBreakingBlock");
  assert.equal(valueAt(piece, "ModelName"), "PieceMod_BnzTestBreakingBlock");
  assert.equal(valueAt(piece, "ParameterClassName"), "VoxelBreakFragmentMapParts");
  assert.equal(valueAt(piece, "PlacementFileName"), "RaceLevelStage");
  const pack = readSarc(madeFile(made, "Pack/Actor/PieceMod_BnzTestBreakingBlock.pack.zs")).files;
  assert.ok(pack.has("Component/Audio/VoxelBreakFragmentPartsRockL.al__Actor__AudioParam.bgyml"), "it has the parts of its model");
});

testOnGame("a moving piece keeps the next point of its model, with a new identifier and the actor of the piece", ({ romfs }) => {
  const rising = { map: "IceTrialStage", objectId: "a85d53b9-a9b7-44b1-9fc2-3743c53b9b62", keepLinks: ["KeyMoveNext"] };
  const nextPoint = { X: { $f32: 0 }, Y: { $f32: 40 }, Z: { $f32: 0 } };
  const block = boxOfRock("BnzTestRisingBlock", { objectModel: rising, set: { "Links.KeyMoveNext.0.Translate": nextPoint } });
  const piece = lastPieceIn(installedOnRace([block], romfs), "ObjectList");
  assert.equal(valueAt(piece, "Links.KeyMoveNext.0.UnitConfigName"), "PieceMod_BnzTestRisingBlock");
  assert.notEqual(valueAt(piece, "Links.KeyMoveNext.0.Id"), "919368b0-d325-41f9-8289-92b6a7ad6f1b");
  assert.throws(() => valueAt(piece, "Links.SwitchStart"), /no value/, "it keeps only the links that the patch names");
});

testOnGame("a model that is not made of voxels is refused", ({ romfs }) => {
  const notVoxels = { map: "RaceLevelStage", objectId: "f80add34-6e6f-41b8-86f3-74fc493447ef" };
  assert.throws(() => installedOnRace([boxOfRock("BnzTestNotVoxel", { objectModel: notVoxels })], romfs), /not made of voxels/);
});

testOnGame("a piece name that the game already uses is refused", ({ romfs }) => {
  assert.throws(() => installedOnRace([boxOfRock("CoreLevelParts00", {})], romfs), /already exists/);
});
