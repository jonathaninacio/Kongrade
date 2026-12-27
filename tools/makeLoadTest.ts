/**
 * Makes mods that measure how much a map can hold before the game no longer loads it.
 *
 *   node tools/makeLoadTest.ts <map> <scenario> <output folder> <N> [<N>…] [--foreign <other map> <count>]
 *
 * It makes one mod for each N, with N blocks under the map (loadTest/blocks.ts). `--foreign` adds objects of another
 * map (loadTest/foreignObjects.ts).
 *
 *   node tools/makeLoadTest.ts <map> <scenario> <output folder> --crowd <other map> <enemies> <platforms>
 *
 * It makes one mod with a crowd out of sight (loadTest/crowd.ts).
 *
 * Each mod is a patch and, beside it, a folder of the same name with the changed files of the game. The contents of the
 * folder go in the "mods" folder of the recomp, while the game is closed.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import type { WrittenOperation } from "../core/bnzon/writtenOperations.ts";
import { patchText } from "../core/bnzon/writtenPatch.ts";
import { ViewerSession } from "../editor/viewer/session/ViewerSession.ts";
import { blockOperations, objectsOfBlock } from "./loadTest/blocks.ts";
import { chooseEnemies, crowdOperations } from "./loadTest/crowd.ts";
import { chooseForeignObjects, type ForeignObjects, foreignOperations } from "./loadTest/foreignObjects.ts";
import { markOperation } from "./loadTest/mark.ts";
import type { GameObject } from "./loadTest/testOperations.ts";
import { type InstalledGame, openInstalledGame } from "./support/installedGame.ts";
import { writeModFolder } from "./support/writeModFolder.ts";

const USAGE = `Usage: node tools/makeLoadTest.ts <map> <scenario> <output folder> <N> [<N>…] [--foreign <other map> <count>]
       node tools/makeLoadTest.ts <map> <scenario> <output folder> --crowd <other map> <enemies> <platforms>
       A crowd has at most one enemy for two platforms.`;

/** The map that is tested, and where the mods are written. */
interface LoadTest {
  readonly game: InstalledGame;
  readonly map: string;
  readonly scenario: number;
  readonly outputFolder: string;
}

function run(words: readonly string[]): void {
  const [map, scenarioText, outputFolder, ...rest] = words;
  const scenario = wholeNumber(scenarioText);
  if (map === undefined || outputFolder === undefined || rest.length === 0) {
    throw new Error(USAGE);
  }
  const test: LoadTest = { game: openInstalledGame(), map, scenario, outputFolder };
  if (rest[0] === "--crowd") {
    makeCrowdTest(test, rest.slice(1));
    return;
  }
  const foreignAt = rest.indexOf("--foreign");
  const counts = foreignAt < 0 ? rest : rest.slice(0, foreignAt);
  makeBlockTests(test, counts.map(wholeNumber), foreignAt < 0 ? [] : rest.slice(foreignAt + 1));
}

function wholeNumber(text: string | undefined): number {
  const number = Number(text);
  if (text === undefined || !Number.isInteger(number)) {
    throw new Error(USAGE);
  }
  return number;
}

function objectsOfTestedMap({ game, map, scenario }: LoadTest): GameObject[] {
  const { objects } = new ViewerSession(game.romfs, game.versions).openMap(map, scenario, null).scene;
  return objects.map((object) => ({ map, scenario, object }));
}

function makeBlockTests(test: LoadTest, counts: readonly number[], [otherMap, foreignCount]: readonly string[]): void {
  const { map, scenario, game } = test;
  const objects = objectsOfTestedMap(test).map(({ object }) => object);
  const copied = objectsOfBlock(objects).map((object) => ({ map, scenario, object }));
  const actors = new Set(objects.map(({ unitName }) => unitName));
  const foreign: ForeignObjects = otherMap === undefined
    ? { objects: [], preload: [] }
    : chooseForeignObjects(new ViewerSession(game.romfs, game.versions), otherMap, actors, wholeNumber(foreignCount));
  tellObjects(foreign);
  const others = foreign.objects.length === 0 ? "" : `-${foreign.objects.length}-of-${otherMap}`;
  for (const count of counts) {
    const blocks = Array.from({ length: count }, (_, index) => blockOperations(map, index + 1, copied));
    writeTest(test, `blocks-${String(count).padStart(2, "0")}${others}`, [
      markOperation(map, count),
      ...foreignOperations(map, foreign),
      ...blocks.flat(),
    ]);
  }
}

function makeCrowdTest(test: LoadTest, [otherMap, enemiesText, platformsText]: readonly string[]): void {
  const size = { enemies: wholeNumber(enemiesText), platforms: wholeNumber(platformsText) };
  if (otherMap === undefined || size.enemies * 2 > size.platforms + 1) {
    throw new Error(USAGE);
  }
  const { game, map } = test;
  const enemies = chooseEnemies(objectsOfTestedMap(test), new ViewerSession(game.romfs, game.versions), otherMap);
  tellObjects(enemies);
  const operations = [markOperation(map, 0), ...crowdOperations(map, enemies, size)];
  writeTest(test, `crowd-${size.enemies}-enemies-${size.platforms}-platforms`, operations);
}

function tellObjects({ objects, preload }: ForeignObjects): void {
  if (objects.length > 0) {
    console.log(`Of other maps: ${objects.map(({ object }) => object.unitName).join(", ")} (${preload.length} files to load).`);
  }
}

/** Writes the patch of a test, and the files of the game that it changes. */
function writeTest({ game, map, scenario, outputFolder }: LoadTest, name: string, operations: readonly WrittenOperation[]): void {
  const text = patchText({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: game.versions.recompVersion ?? "unknown",
    game: "Donkey Kong Bananza",
    gameVersion: game.versions.gameVersion ?? "unknown",
    tool: "Kongrade Editor",
    name: `Load test of ${map}: ${name}`,
    author: "Kongrade load tests",
    idNamespace: `kongrade-editor/load-tests/${map}/${name}`,
    map,
    scenario,
    layerCount: 1,
    operations,
  });
  const path = join(outputFolder, `${map}-${name}`);
  mkdirSync(outputFolder, { recursive: true });
  writeFileSync(`${path}.bnzon`, text);
  writeModFolder(applyBnzonPatch(parseBnzon(text), game.romfs, game.versions, new Map()), path);
}

run(process.argv.slice(2));
