/**
 * A crowd out of sight, to see whether the game takes time for what is far from the player. Platforms are in a grid far
 * under the map, and there is an enemy on one platform in two.
 */

import type { WrittenOperation } from "../../core/bnzon/writtenOperations.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";
import type { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import type { ForeignObjects } from "./foreignObjects.ts";
import { copyTo, type GameObject, PLATFORM_HEIGHT, preload, rockCylinder, rockPiece } from "./testOperations.ts";

const ENEMIES_OF_OTHER_MAP = ["Zain", "Dangoro", "Hopper", "SmallLizard", "SmallMole", "LaserLauncher"];
const ENEMIES_OF_TESTED_MAP = ["SmallRat"];
/** In metres. */
const HEIGHT = -750;
const SPACING = 25;
const PLATFORM_RADIUS = 9;

export interface CrowdSize {
  readonly enemies: number;
  readonly platforms: number;
}

/** The enemies of the crowd: those of the other map, then those of the tested map. */
export function chooseEnemies(tested: readonly GameObject[], session: ViewerSession, map: string): ForeignObjects {
  const { objects } = session.openMap(map, 1, null).scene;
  const others = ENEMIES_OF_OTHER_MAP.flatMap((actor) => objects.filter((object) => isFreeEnemy(object, actor)).slice(0, 1));
  const own = ENEMIES_OF_TESTED_MAP.flatMap((actor) => tested.filter(({ object }) => isFreeEnemy(object, actor)).slice(0, 1));
  const { resources } = session.map.captureResources(others);
  return { objects: [...others.map((object) => ({ map, scenario: 1, object })), ...own], preload: resources.preloadPaths };
}

function isFreeEnemy({ list, unitName, links }: SceneObject, actor: string): boolean {
  return list === "ObjectList" && unitName === actor && links.length === 0;
}

export function crowdOperations(map: string, { objects, preload: files }: ForeignObjects, size: CrowdSize): WrittenOperation[] {
  const side = Math.ceil(Math.sqrt(size.platforms));
  const middle = ((side - 1) * SPACING) / 2;
  const operations = Array.from({ length: size.platforms }, (_, index): WrittenOperation[] => {
    const [x, z] = [(index % side) * SPACING - middle, Math.floor(index / side) * SPACING - middle];
    const name = `BnzCrowdPlatform${String(index + 1).padStart(3, "0")}`;
    const shapes = [rockCylinder(PLATFORM_RADIUS, PLATFORM_HEIGHT)];
    const platform = rockPiece(map, name, `crowd-platform-${index + 1}`, { X: x, Y: HEIGHT, Z: z }, shapes);
    const enemyIndex = index / 2;
    const enemy = Number.isInteger(enemyIndex) && enemyIndex < size.enemies ? objects[enemyIndex % objects.length] : undefined;
    const place = { X: x, Y: HEIGHT + PLATFORM_HEIGHT + 1, Z: z };
    return enemy === undefined ? [platform] : [platform, copyTo(map, enemy, `crowd-enemy-${enemyIndex + 1}`, place)];
  });
  return [...operations.flat(), ...preload(map, files)];
}
