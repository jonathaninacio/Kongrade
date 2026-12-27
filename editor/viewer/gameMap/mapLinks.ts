/**
 * The links of the objects of a map, and the switches that these links lead to.
 */

import type { BymlHash } from "../../../core/formats/byml/bymlTypes.ts";
import type { LinkTargetKind, SceneLink, SceneObject, SceneSwitch } from "./mapTypes.ts";
import { linkNamesOf, targetsOf, textIn } from "./objectFields.ts";

/** A target has its own links, and their targets too. The links that are deeper than this are not read. */
const MOST_LEVELS = 8;
/** The actors of the switches have a name that starts like this. */
const SWITCH_ACTOR = "StageSwitch";
/** The actor of a switch that the save of the player keeps. */
const SAVED_SWITCH = "StageSwitchSave";

/**
 * The links of an object, and the ones of its targets. `placedIds` has the Ids of the objects that the map has in its
 * lists.
 */
export function linksOf(object: BymlHash, placedIds: ReadonlySet<string>, level = 0): SceneLink[] {
  return linkNamesOf(object).flatMap((name) => targetsOf(object, name).map((target) => readLink(name, target, placedIds, level)));
}

function readLink(name: string, target: BymlHash, placedIds: ReadonlySet<string>, level: number): SceneLink {
  const targetId = textIn(target, "Id") ?? "";
  const targetUnit = textIn(target, "UnitConfigName") ?? "";
  return {
    name,
    targetId,
    linkType: textIn(target, "LinkType") ?? "",
    targetKind: kindOfTarget(targetId, targetUnit, placedIds),
    targetLabel: textIn(target, "comment") ?? textIn(target, "LinkLabel") ?? targetUnit,
    targetUnit,
    targetClass: textIn(target, "ParameterClassName") ?? "",
    targetLinks: level + 1 < MOST_LEVELS ? linksOf(target, placedIds, level + 1) : [],
  };
}

function kindOfTarget(id: string, unit: string, placedIds: ReadonlySet<string>): LinkTargetKind {
  if (unit.startsWith(SWITCH_ACTOR)) {
    return "switch";
  }
  return placedIds.has(id) ? "object" : "other";
}

/** The switches of a map, found in the links of its objects. */
export function switchesOf(objects: readonly SceneObject[]): SceneSwitch[] {
  const switches = new Map<string, { readonly label: string; readonly saved: boolean; readonly writers: string[]; readonly readers: string[] }>();
  for (const { id, links } of objects) {
    for (const { targetId, targetKind, targetLabel, targetUnit, linkType } of links) {
      if (targetKind === "switch") {
        const users = switches.get(targetId) ?? { label: targetLabel, saved: targetUnit === SAVED_SWITCH, writers: [], readers: [] };
        (linkType === "Write" ? users.writers : users.readers).push(id);
        switches.set(targetId, users);
      }
    }
  }
  return [...switches].map(([id, users]) => ({ id, ...users }));
}
