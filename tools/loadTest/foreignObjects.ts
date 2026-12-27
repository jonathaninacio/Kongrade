/**
 * Objects of another map, whose files the tested map does not load. They stand in a grid beside the mark, where the
 * player sees them.
 */

import type { WrittenOperation } from "../../core/bnzon/writtenOperations.ts";
import { editModeOf } from "../../editor/viewer/gameMap/editModes.ts";
import type { SceneObject } from "../../editor/viewer/gameMap/mapTypes.ts";
import type { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { MARK_PLACE } from "./mark.ts";
import { copyTo, type GameObject, preload } from "./testOperations.ts";

/** The classes that need other objects, such as the bosses, the doors, the bananas and the lifts. */
const NEEDS_OTHERS =
  /Boss|Door|Bananamond|CheckPoint|Elevator|Sinkhole|Minecart|Rope|Station|Switch|Warp|Goal|Start|Camera|Demo|Director|Area|Rail|Cannon|Shop|Mission|Fossil|Closet|Amiibo/;
const OBJECTS_IN_ROW = 6;
/** In metres. */
const SPACING = 5;

/** Objects of a map of the game, and the files that this map loads for them. */
export interface ForeignObjects {
  readonly objects: readonly GameObject[];
  readonly preload: readonly string[];
}

/** Chooses objects of another map, of as many classes as possible. `actors` are the ones that the tested map has. */
export function chooseForeignObjects(session: ViewerSession, map: string, actors: ReadonlySet<string>, count: number): ForeignObjects {
  const { objects } = session.openMap(map, 1, null).scene;
  const usable = objects.filter((object) => isAlone(object) && !actors.has(object.unitName));
  const byClass = Map.groupBy(firstOfEachActor(usable), ({ className }) => className);
  const chosen = inTurns([...byClass.values()]).slice(0, count);
  if (chosen.length < count) {
    throw new Error(`Only ${chosen.length} objects of ${map} can be used, and ${count} are asked for.`);
  }
  const { resources } = session.map.captureResources(chosen);
  return { objects: chosen.map((object) => ({ map, scenario: 1, object })), preload: resources.preloadPaths };
}

function isAlone(object: SceneObject): boolean {
  return object.list === "ObjectList" && object.links.length === 0 && object.modelName !== null && editModeOf(object) === "scene" &&
    !NEEDS_OTHERS.test(object.className);
}

function firstOfEachActor(objects: readonly SceneObject[]): SceneObject[] {
  const actors = new Set<string>();
  return objects.filter(({ unitName }) => !actors.has(unitName) && actors.add(unitName));
}

/** The first of each list, then the second of each list, and so on. */
function inTurns<Item>(lists: readonly (readonly Item[])[]): Item[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, place) => lists.flatMap((list) => list.slice(place, place + 1))).flat();
}

export function foreignOperations(map: string, foreign: ForeignObjects): WrittenOperation[] {
  const copies = foreign.objects.map((object, index) =>
    copyTo(map, object, `load-foreign-${index}`, {
      X: MARK_PLACE.X - 6 - (index % OBJECTS_IN_ROW) * SPACING,
      Y: MARK_PLACE.Y + 1,
      Z: MARK_PLACE.Z - 8 - Math.floor(index / OBJECTS_IN_ROW) * SPACING,
    }));
  return [...copies, ...preload(map, foreign.preload)];
}
