/**
 * The names that the patcher gives when a file would take the number of another file in the resource size table
 * (core/bnzon/apply/freeNames.ts).
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32 } from "node:zlib";
import { freeName } from "../../core/bnzon/apply/freeNames.ts";
import { type PatchResult, PatchRun } from "../../core/bnzon/apply/patchRun.ts";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { readResourceSizeTable, writeResourceSizeTable } from "../../core/formats/resourceSizeTable.ts";
import { writeStl } from "../../core/formats/stl.ts";
import type { RomfsReader } from "../../core/game/RomfsReader.ts";
import { LayeredSource } from "../../core/maps/layeredSource.ts";
import type { GameFileSource } from "../../core/maps/stageMapFile.ts";
import { RESOURCE_SIZE_TABLE_PATH } from "../../core/patcher/resourceSizes.ts";
import { MINER } from "../support/bananaPatches.ts";
import { boxTriangles } from "../support/boxTriangles.ts";
import { testsOnGame } from "../support/gameFiles.ts";
import { assertPreloadedOnce, madeRaceMap, madeSizeTable, objectsOfAllScenarios, racePatchText } from "../support/madeFiles.ts";
import { boxOfRock } from "../support/pieceOperations.ts";
import { voxelCopy } from "../support/silhouettes.ts";

/** Two names of files that have the same number, whatever comes before and after them. They were searched for. */
const TWINS = ["Rock66beb09d789", "Rock912f1ee7383"] as const;
/** The room of the files that already have the number of a new file. */
const ROOM_OF_OTHERS = 32;

const pathsOf = (name: string): string[] => [`Voxel/Geometry/${name}.alsarc.zs`, `Actor/${name}.bgyml`];

/** A game that only has a size table, with these paths in it. */
function gameWithTable(paths: readonly string[]): GameFileSource {
  const roomByHash = new Map(paths.map((path) => [crc32(path), ROOM_OF_OTHERS]));
  const table = writeResourceSizeTable({ version: 1, nameLength: 160, roomByHash, roomByName: new Map() });
  return { has: (path) => path === RESOURCE_SIZE_TABLE_PATH, readFile: () => table };
}

const runOn = (paths: readonly string[], namespace = "test/names", forPreview = false): PatchRun =>
  new PatchRun(gameWithTable(paths), namespace, new Map(), forPreview);

test("a name whose files have a free number is kept", () => {
  assert.equal(freeName(runOn(["Actor/Other.bgyml"]), "Rock", pathsOf), "Rock");
});

test("another name is taken when the number of a file is taken, in the game or inside a pack", () => {
  for (const taken of ["Voxel/Geometry/Rock.alsarc", "Actor/Rock.bgyml"]) {
    const run = runOn([taken]);
    const name = freeName(run, "Rock", pathsOf);
    assert.match(name, /^Rock_[0-9a-f]{8}$/);
    assert.equal(freeName(run, "Rock", pathsOf), name, "the same file asked for twice");
    assert.equal(freeName(runOn([taken]), "Rock", pathsOf), name, "the same mod installed again");
    assert.notEqual(freeName(runOn([taken], "test/other"), "Rock", pathsOf), name, "another mod");
  }
});

test("the next name is tried when the second one is taken too", () => {
  const second = freeName(runOn(["Actor/Rock.bgyml"]), "Rock", pathsOf);
  const third = freeName(runOn(["Actor/Rock.bgyml", `Actor/${second}.bgyml`]), "Rock", pathsOf);
  assert.match(third, /^Rock_[0-9a-f]{8}$/);
  assert.notEqual(third, second);
});

test("two new files of a mod never have the same number", () => {
  const [first, second] = TWINS;
  assert.equal(crc32(`Actor/${first}.bgyml`), crc32(`Actor/${second}.bgyml`));
  const run = runOn([]);
  assert.equal(freeName(run, first, pathsOf), first);
  assert.match(freeName(run, second, pathsOf), new RegExp(`^${second}_[0-9a-f]{8}$`));
});

test("a preview keeps the names, because it writes no table", () => {
  assert.equal(freeName(runOn(["Actor/Rock.bgyml"], "test/names", true), "Rock", pathsOf), "Rock");
});

/** A character that shows a scene: it needs a dialogue, the settings of the dialogue and an actor. */
const SCENE: JsonObject = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: MINER,
  idSeed: "scene",
  moveTo: { X: 228, Y: -295, Z: 111 },
  talk: "message",
  line: "Look over there!",
  scene: { waitFrames: 60, camera: { lookAt: { X: 228, Y: -295, Z: 111 }, angleH: 0, angleV: 15, distance: 25 } },
};

testsOnGame("a mod whose files all have a number that is taken", ({ romfs }) => {
  const operations = [boxOfRock("BnzTestTaken", {}), voxelCopy("body", { models: ["box.stl"] }, 0), SCENE];
  const assets = new Map([["box.stl", writeStl(boxTriangles([-2.5, 1, 0.5], [2.5, 5, 1.5]))]]);
  const install = (source: GameFileSource, chosen: readonly JsonObject[] = operations, title = "test"): PatchResult =>
    applyBnzonPatch(parseBnzon(racePatchText(chosen, { name: title })), source, null, assets);

  const usual = install(romfs);
  const gameNumbers = readResourceSizeTable(romfs.readFile(RESOURCE_SIZE_TABLE_PATH)).roomByHash;
  const usualNumbers = [...madeSizeTable(usual).roomByHash.keys()].filter((number) => !gameNumbers.has(number));
  const crowded = crowdedGame(romfs, usualNumbers);
  const made = install(crowded);
  const newPaths = (result: PatchResult): string[] => [...result.files.keys()].filter((path) => !romfs.has(path));

  test("it is installed, and the other files keep their room", () => {
    const { roomByHash } = madeSizeTable(made);
    assert.ok(usualNumbers.length > 20, `${usualNumbers.length} new files`);
    assert.ok(usualNumbers.every((number) => roomByHash.get(number) === ROOM_OF_OTHERS));
    assert.equal(roomByHash.size, gameNumbers.size + 2 * usualNumbers.length, "each new file has a number of its own");
  });

  test("all its new files have another name, and the map uses them", () => {
    const paths = newPaths(made);
    assert.equal(paths.length, newPaths(usual).length);
    assert.deepEqual(paths.filter((path) => usual.files.has(path)), []);
    const actors = new Set(paths.flatMap((path) => /^Pack\/Actor\/(.+)\.pack\.zs$/.exec(path)?.[1] ?? []));
    const used = objectsOfAllScenarios(madeRaceMap(made)).filter((object) => actors.has(String(object["UnitConfigName"])));
    assert.ok(used.length >= 2, "both characters");
    const loaded = paths.filter((path) => /^(Pack\/Actor|Voxel\/Geometry)\//.test(path)).map((path) => path.replace(/\.zs$/, ""));
    assertPreloadedOnce(made, loaded.filter((path) => !path.includes("BnzTestTaken")));
  });

  test("the title of the mod changes nothing", () => {
    const again = newPaths(install(crowded, [SCENE], "Another title"));
    assert.ok(again.length > 0);
    assert.deepEqual(again.filter((path) => !made.files.has(path)), []);
  });
});

/** The game, with files that already have these numbers. */
function crowdedGame(romfs: RomfsReader, numbers: readonly number[]): GameFileSource {
  const table = readResourceSizeTable(romfs.readFile(RESOURCE_SIZE_TABLE_PATH));
  numbers.forEach((number) => table.roomByHash.set(number, ROOM_OF_OTHERS));
  const crowded = new LayeredSource(romfs);
  crowded.changed.set(RESOURCE_SIZE_TABLE_PATH, writeResourceSizeTable(table));
  return crowded;
}
