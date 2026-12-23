/**
 * Load tests: how much a map holds before the game stops loading it.
 * Each test mod adds N blocks under the map; a block stands for a realistic added sublayer: a voxel platform (a
 * cylinder 30 m across, 5 m thick) and 50 copies of the map's own objects, of the kinds and in the shares the map has
 * them (breakable pieces, pieces that shatter, shelters, fixed scenery, fragments, decals, item boxes, an enemy, an
 * NPC). The blocks are stacked one under the other, 250 m apart, from 700 m under the map's origin: the game loads a map
 * whole, so they need not be reachable.
 *
 *   node tools/makeLoadTest.ts <map> <scenario> <output folder> <N> [<N>…] [--foreign <other map> <count>]
 *
 * With --foreign, each test also gets <count> objects copied from another map, of packs the map does not have (new
 * resources to load: their preload lines are added), in a grid beside the mark, where the player sees them.
 *
 * With --crowd, the test is instead a crowd out of sight, to see whether the game ignores what is far from the player:
 * <platforms> voxel platforms in one sublayer 800 m under the map, in a grid, and <enemies> live enemies of another
 * map (and the map's own rat) standing on them, one platform in two; the mark is the column alone (no post).
 *
 *   node tools/makeLoadTest.ts <map> <scenario> <output folder> --crowd <other map> <enemies> <platforms>
 *
 * For each N it writes `<map>-charge-<N>.bnzon` and, beside it, the folder `<map>-charge-<N>/` with the changed game
 * files at their game paths: the folder's content goes into the recomp's "mods" folder (with the game closed).
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyBnzonPatch } from "../core/bnzon/applyPatch.ts";
import { parseBnzon } from "../core/bnzon/parseBnzon.ts";
import { findGameInstallFolder, openGameInstallation } from "../core/game/gameInstallation.ts";
import { readInstalledVersions } from "../core/game/installedVersions.ts";
import { RomfsReader } from "../core/game/RomfsReader.ts";
import { editModeOf } from "../editor/viewer/editModes.ts";
import type { SceneObject } from "../editor/viewer/sceneData.ts";
import { ViewerSession } from "../editor/viewer/viewerSession.ts";

/** What a block copies: a class of the map and how many of it (50 in all). */
const BLOCK_RECIPE: readonly (readonly [string, number])[] = [
  ["BreakMapParts", 18],
  ["BlowBreakMapParts", 8],
  ["CoverMapParts", 6],
  ["FixMapParts", 6],
  ["VoxelBreakFragmentMapParts", 6],
  ["DecorationDecalMapParts", 2],
  ["ThrowableItemBox", 2],
  ["Lizard", 1],
  ["Npc2VoxelTalkerDefault", 1],
];
const FIRST_DEPTH = -700;
const BLOCK_SPACING = 250;
const PLATFORM_RADIUS = 30;
const PLATFORM_HEIGHT = 5;

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The objects a block copies: for each class of the recipe, its first objects of different packs, without links. */
function blockObjects(objects: readonly SceneObject[]): SceneObject[] {
  const chosen: SceneObject[] = [];
  for (const [className, count] of BLOCK_RECIPE) {
    // Without links first (no tie to the map's switches), then any.
    const candidates = objects
      .filter((object) => object.list === "ObjectList" && object.className === className && editModeOf(object) !== "source")
      .sort((a, b) => a.links.length - b.links.length);
    // One per pack first (variety), then the others, until the count.
    const seenUnits = new Set<string>();
    const firstOfPack = candidates.filter((object) => !seenUnits.has(object.unitName) && seenUnits.add(object.unitName) !== undefined);
    const picked = [...firstOfPack, ...candidates.filter((object) => !firstOfPack.includes(object))].slice(0, count);
    if (picked.length < count) {
      throw new Error(`The map has only ${picked.length} usable "${className}" (the recipe asks for ${count}).`);
    }
    chosen.push(...picked);
  }
  return chosen;
}

/**
 * A mark that shows the test is installed, near where the player arrives (Race: the welcome island's checkpoint, at
 * 296, 44, -18): a stone column 25 m high and, beside it, one small post per block (10 posts: the 10-block test).
 */
const MARK_POSITION = { X: 306, Y: 44, Z: -30 };

function markOperation(map: string, blocks: number): object {
  const posts = Array.from({ length: blocks }, (_, index) => ({
    shape: "cylinder",
    centerX: 4 + (index % 10) * 1.6,
    centerZ: Math.floor(index / 10) * 1.6,
    baseY: 0,
    height: 2.5,
    radius: 0.5,
    material: "Rock_Type_00",
  }));
  return {
    operation: "addVoxelPiece",
    map,
    scenarios: "all",
    name: "BnzLoadMark",
    partsType: "MapObjDefault80cm",
    position: MARK_POSITION,
    rotationY: 0,
    idSeed: "load-mark",
    shapes: [{ shape: "cylinder", centerX: 0, centerZ: 0, baseY: 0, height: 25, radius: 1.5, material: "Rock_Type_00" }, ...posts],
  };
}

/** Classes that depend on others (bosses, doors, bananas, carts, switches, lifts…): not copied as foreign objects. */
const NOT_FOREIGN = /Boss|Door|Bananamond|CheckPoint|Elevator|Sinkhole|Minecart|Rope|Station|Switch|Warp|Goal|Start|Camera|Demo|Director|Area|Rail|Cannon|Shop|Mission|Fossil|Closet|Amiibo/;

/** Foreign objects: from another map, of packs the map does not have, with a model, without links; one per pack, by class in turn. */
function foreignObjects(foreign: readonly SceneObject[], mapUnits: ReadonlySet<string>, count: number): SceneObject[] {
  const candidates = foreign.filter(
    (object) =>
      object.list === "ObjectList" &&
      object.links.length === 0 &&
      object.modelName !== null &&
      editModeOf(object) === "scene" &&
      !mapUnits.has(object.unitName) &&
      !NOT_FOREIGN.test(object.className),
  );
  const byClass = new Map<string, SceneObject[]>();
  const seenUnits = new Set<string>();
  for (const object of candidates) {
    if (!seenUnits.has(object.unitName)) {
      seenUnits.add(object.unitName);
      byClass.set(object.className, [...(byClass.get(object.className) ?? []), object]);
    }
  }
  // One class after the other, for variety.
  const chosen: SceneObject[] = [];
  for (let round = 0; chosen.length < count && [...byClass.values()].some((list) => list.length > round); round++) {
    for (const list of byClass.values()) {
      const object = list[round];
      if (object !== undefined && chosen.length < count) {
        chosen.push(object);
      }
    }
  }
  if (chosen.length < count) {
    throw new Error(`Only ${chosen.length} foreign objects fit (asked for ${count}).`);
  }
  return chosen;
}

/** The enemies of the crowd test, by pack (the other map's, and Race's rat); the first of each found, in turn. */
const CROWD_ENEMIES = ["Zain", "Dangoro", "Hopper", "SmallLizard", "SmallMole", "LaserLauncher", "SmallRat"];
const OWN_ENEMIES = new Set(["SmallRat"]);
const CROWD_DEPTH = -750;
const CROWD_SPACING = 25;
const CROWD_PLATFORM_RADIUS = 9;

interface CrowdSet {
  readonly map: string;
  readonly enemies: readonly SceneObject[];
  readonly preload: readonly string[];
  readonly enemyCount: number;
  readonly platformCount: number;
}

/** The crowd: platforms in a square grid around the map's centre, an enemy over one platform in two. */
function crowdOperations(map: string, scenario: number, crowd: CrowdSet): object[] {
  const side = Math.ceil(Math.sqrt(crowd.platformCount));
  const centre = ((side - 1) * CROWD_SPACING) / 2;
  const operations: object[] = [];
  for (let index = 0; index < crowd.platformCount; index++) {
    const x = (index % side) * CROWD_SPACING - centre;
    const z = Math.floor(index / side) * CROWD_SPACING - centre;
    operations.push({
      operation: "addVoxelPiece",
      map,
      scenarios: "all",
      name: `BnzCrowdPlatform${String(index + 1).padStart(3, "0")}`,
      partsType: "MapObjDefault80cm",
      position: { X: x, Y: CROWD_DEPTH, Z: z },
      rotationY: 0,
      idSeed: `crowd-platform-${index + 1}`,
      shapes: [{ shape: "cylinder", centerX: 0, centerZ: 0, baseY: 0, height: PLATFORM_HEIGHT, radius: CROWD_PLATFORM_RADIUS, material: "Rock_Type_00" }],
    });
    const enemyIndex = index / 2;
    const enemy = crowd.enemies[enemyIndex % crowd.enemies.length];
    if (index % 2 === 0 && enemyIndex < crowd.enemyCount && enemy !== undefined) {
      const own = OWN_ENEMIES.has(enemy.unitName);
      operations.push({
        operation: "copyObject",
        fromMap: own ? map : crowd.map,
        fromScenario: own ? scenario : 1,
        fromList: enemy.list,
        objectId: enemy.id,
        toMap: map,
        scenarios: "all",
        toList: enemy.list,
        idSeed: `crowd-enemy-${enemyIndex + 1}`,
        moveTo: { X: x, Y: CROWD_DEPTH + PLATFORM_HEIGHT + 1, Z: z },
      });
    }
  }
  if (crowd.preload.length > 0) {
    operations.push({ operation: "addPreloadEntries", map, scenarios: "all", entries: crowd.preload });
  }
  return operations;
}

interface ForeignSet {
  readonly map: string;
  readonly objects: readonly SceneObject[];
  readonly preload: readonly string[];
}

/** The foreign objects in a grid of 6 per row, 5 m apart, beside the mark; and their preload lines. */
function foreignOperations(map: string, set: ForeignSet): object[] {
  const operations: object[] = set.objects.map((object, index) => ({
    operation: "copyObject",
    fromMap: set.map,
    fromScenario: 1,
    fromList: object.list,
    objectId: object.id,
    toMap: map,
    scenarios: "all",
    toList: object.list,
    idSeed: `load-foreign-${index}`,
    moveTo: { X: MARK_POSITION.X - 6 - (index % 6) * 5, Y: MARK_POSITION.Y + 1, Z: MARK_POSITION.Z - 8 - Math.floor(index / 6) * 5 },
  }));
  if (set.preload.length > 0) {
    operations.push({ operation: "addPreloadEntries", map, scenarios: "all", entries: set.preload });
  }
  return operations;
}

function patchText(
  map: string,
  scenario: number,
  blocks: number,
  objects: readonly SceneObject[],
  versions: { recompVersion: string; gameVersion: string },
  foreign: ForeignSet | null,
  crowd: CrowdSet | null = null,
): string {
  const operations: object[] = [
    markOperation(map, blocks),
    ...(foreign === null ? [] : foreignOperations(map, foreign)),
    ...(crowd === null ? [] : crowdOperations(map, scenario, crowd)),
  ];
  for (let block = 0; block < blocks; block++) {
    const y = FIRST_DEPTH - block * BLOCK_SPACING;
    operations.push({
      operation: "addVoxelPiece",
      map,
      scenarios: "all",
      name: `BnzLoadPlatform${String(block + 1).padStart(2, "0")}`,
      partsType: "MapObjDefault80cm",
      position: { X: 0, Y: y, Z: 0 },
      rotationY: 0,
      idSeed: `load-${block + 1}-platform`,
      shapes: [{ shape: "cylinder", centerX: 0, centerZ: 0, baseY: 0, height: PLATFORM_HEIGHT, radius: PLATFORM_RADIUS, material: "Rock_Type_00" }],
    });
    objects.forEach((object, index) => {
      // On a ring over the platform, a little above it.
      const angle = (index / objects.length) * Math.PI * 2;
      const radius = 8 + (index % 3) * 6;
      operations.push({
        operation: "copyObject",
        fromMap: map,
        fromScenario: scenario,
        fromList: object.list,
        objectId: object.id,
        toMap: map,
        scenarios: "all",
        toList: object.list,
        idSeed: `load-${block + 1}-${index}`,
        moveTo: { X: Math.cos(angle) * radius, Y: y + PLATFORM_HEIGHT + 1, Z: Math.sin(angle) * radius },
      });
    });
  }
  return `${JSON.stringify(
    {
      format: "bnzon",
      formatVersion: 1,
      recompVersion: versions.recompVersion,
      game: "Donkey Kong Bananza",
      gameVersion: versions.gameVersion,
      tool: "Kongrade Editor",
      name:
        crowd === null
          ? `${map} load test, ${blocks} block(s)${foreign === null ? "" : `, ${foreign.objects.length} objects of ${foreign.map}`}`
          : `${map} load test, a crowd out of sight: ${crowd.enemyCount} enemies on ${crowd.platformCount} platforms`,
      author: "Kongrade Editor load tests",
      idNamespace:
        crowd === null
          ? `kongrade-editor/load-tests/${map}/${blocks}${foreign === null ? "" : `/${foreign.map}-${foreign.objects.length}`}`
          : `kongrade-editor/load-tests/${map}/crowd-${crowd.enemyCount}-${crowd.platformCount}`,
      map,
      scenario,
      layerCount: 1,
      operations,
    },
    null,
    2,
  )}\n`;
}

function run(argumentsList: readonly string[]): number {
  const crowdAt = argumentsList.indexOf("--crowd");
  if (crowdAt >= 0) {
    return runCrowd(argumentsList.slice(0, crowdAt), argumentsList.slice(crowdAt + 1));
  }
  const foreignAt = argumentsList.indexOf("--foreign");
  const plain = foreignAt < 0 ? argumentsList : argumentsList.slice(0, foreignAt);
  const foreignMap = foreignAt < 0 ? null : (argumentsList[foreignAt + 1] ?? null);
  const foreignCount = foreignAt < 0 ? 0 : Number(argumentsList[foreignAt + 2]);
  const [map, scenarioText, outputFolder, ...counts] = plain;
  const scenario = Number(scenarioText);
  if (map === undefined || outputFolder === undefined || counts.length === 0 || !Number.isInteger(scenario)) {
    console.error("Usage: node tools/makeLoadTest.ts <map> <scenario> <output folder> <N> [<N>…]");
    return 2;
  }
  const opened = openGame();
  if (typeof opened === "string") {
    console.error(opened);
    return 1;
  }
  const { installed, versions, game } = opened;
  const scene = new ViewerSession(game, installed).openScene(map, scenario, null);
  const objects = blockObjects(scene.objects);
  console.log(`A block: 1 platform and ${objects.length} copies (${BLOCK_RECIPE.map(([name, count]) => `${count} ${name}`).join(", ")}).`);
  let foreign: ForeignSet | null = null;
  if (foreignMap !== null) {
    const session = new ViewerSession(game, installed);
    const other = session.openScene(foreignMap, 1, null);
    const chosen = foreignObjects(other.objects, new Set(scene.objects.map((object) => object.unitName)), foreignCount);
    // Their preload lines in their own map (editor/viewer/captureResources.ts), added to the map's list.
    const { resources } = session.captureResources(
      chosen.map((object) => ({ id: object.id, unitName: object.unitName, modelName: object.modelName, pieceGeometry: object.pieceGeometry })),
    );
    foreign = { map: foreignMap, objects: chosen, preload: resources.preloadPaths };
    console.log(`Foreign: ${chosen.length} objects of ${foreignMap} (${[...new Set(chosen.map((object) => object.className))].join(", ")}), ${resources.preloadPaths.length} preload lines.`);
    for (const object of chosen) {
      console.log(`  ${object.className} ${object.unitName}`);
    }
  }
  for (const countText of counts) {
    const blocks = Number(countText);
    const name = `${map}-charge-${String(blocks).padStart(2, "0")}${foreign === null ? "" : `-${foreign.map.replace(/LevelStage$/, "").toLowerCase()}-${foreign.objects.length}`}`;
    const text = patchText(map, scenario, blocks, objects, versions, foreign);
    writeTest(outputFolder, name, text, game, installed);
    console.log(`${name}: ${blocks} block(s), ${blocks * (objects.length + 1) + (foreign?.objects.length ?? 0)} elements added.`);
  }
  return 0;
}

interface OpenedGame {
  readonly installed: ReturnType<typeof readInstalledVersions>;
  readonly versions: { recompVersion: string; gameVersion: string };
  readonly game: RomfsReader;
}

function openGame(): OpenedGame | string {
  const installFolder = findGameInstallFolder(projectRoot, process.env);
  if (installFolder === null) {
    return "No game installation found.";
  }
  const installation = openGameInstallation(installFolder);
  if ("problem" in installation) {
    return installation.problem;
  }
  const installed = readInstalledVersions(installation.installFolder);
  return {
    installed,
    versions: { recompVersion: installed.recompVersion ?? "unknown", gameVersion: installed.gameVersion ?? "unknown" },
    game: new RomfsReader(installation),
  };
}

/** Writes the test's patch, applies it, and writes the changed game files in the test's folder. */
function writeTest(outputFolder: string, name: string, text: string, game: RomfsReader, installed: OpenedGame["installed"]): void {
  {
    mkdirSync(outputFolder, { recursive: true });
    writeFileSync(join(outputFolder, `${name}.bnzon`), text);
    const started = performance.now();
    const result = applyBnzonPatch(parseBnzon(text), game, installed, new Map());
    const folder = join(outputFolder, name);
    rmSync(folder, { recursive: true, force: true });
    let bytes = 0;
    for (const [gamePath, data] of result.files) {
      const target = join(folder, ...gamePath.split("/"));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, data);
      bytes += data.length;
    }
    for (const warning of result.warnings) {
      console.warn(`  ${name}: warning: ${warning}`);
    }
    console.log(`${name}: ${result.files.size} files (${(bytes / 1e6).toFixed(1)} MB), ${((performance.now() - started) / 1000).toFixed(1)} s.`);
  }
}

/** The crowd test (--crowd <other map> <enemies> <platforms>). */
function runCrowd(plain: readonly string[], crowdArguments: readonly string[]): number {
  const [map, scenarioText, outputFolder] = plain;
  const [otherMap, enemiesText, platformsText] = crowdArguments;
  const scenario = Number(scenarioText);
  const enemyCount = Number(enemiesText);
  const platformCount = Number(platformsText);
  if (
    map === undefined ||
    outputFolder === undefined ||
    otherMap === undefined ||
    !Number.isInteger(scenario) ||
    !Number.isInteger(enemyCount) ||
    !Number.isInteger(platformCount) ||
    enemyCount * 2 > platformCount + 1
  ) {
    console.error("Usage: node tools/makeLoadTest.ts <map> <scenario> <output folder> --crowd <other map> <enemies> <platforms> (platforms >= 2 x enemies - 1)");
    return 2;
  }
  const opened = openGame();
  if (typeof opened === "string") {
    console.error(opened);
    return 1;
  }
  const { installed, versions, game } = opened;
  const own = new ViewerSession(game, installed).openScene(map, scenario, null).objects;
  // The other map's session stays open: its enemies' preload lines are read from it.
  const otherSession = new ViewerSession(game, installed);
  const other = otherSession.openScene(otherMap, 1, null).objects;
  const enemies = CROWD_ENEMIES.flatMap((unit) => {
    const found = (OWN_ENEMIES.has(unit) ? own : other).find((object) => object.list === "ObjectList" && object.unitName === unit && object.links.length === 0);
    return found === undefined ? [] : [found];
  });
  const { resources } = otherSession.captureResources(
    enemies
      .filter((enemy) => !OWN_ENEMIES.has(enemy.unitName))
      .map((object) => ({ id: object.id, unitName: object.unitName, modelName: object.modelName, pieceGeometry: object.pieceGeometry })),
  );
  console.log(`Enemies: ${enemies.map((enemy) => enemy.unitName).join(", ")} (${resources.preloadPaths.length} preload lines).`);
  const crowd: CrowdSet = { map: otherMap, enemies, preload: resources.preloadPaths, enemyCount, platformCount };
  const name = `${map}-foule-${enemyCount}-ennemis-${platformCount}-terrains`;
  writeTest(outputFolder, name, patchText(map, scenario, 0, [], versions, null, crowd), game, installed);
  console.log(`${name}: ${platformCount} platforms and ${enemyCount} enemies, at ${CROWD_DEPTH} m.`);
  return 0;
}

process.exitCode = run(process.argv.slice(2));
