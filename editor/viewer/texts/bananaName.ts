/**
 * The name of a banana, as the collection of the player shows it. The patcher adds each banana of a mod to this
 * collection, with its name.
 */

import type { GameNameKind } from "./gameName.ts";
import type { TextShape } from "./textShape.ts";

/** The longest names among the 763 bananas of the game. */
export const BANANA_NAME_SHAPE: TextShape = {
  lines: 1,
  length: {
    USen: 35,
    EUen: 35,
    USfr: 36,
    EUfr: 36,
    USes: 45,
    EUes: 39,
    EUde: 35,
    EUit: 38,
    EUnl: 36,
    EUpl: 43,
    EUru: 40,
    USpt: 37,
    JPja: 20,
    KRko: 22,
    CNzh: 14,
    TWzh: 14,
    THth: 56,
  },
};

/**
 * The bananas that the collection counts. Other objects of the game have a name that starts in the same way, but they
 * are only decor, or the small chips that the player also collects.
 */
const BANANA_UNITS: ReadonlySet<string> = new Set(["Bananamond", "BananamondBoss", "BananamondSub", "BananamondSubHang"]);

export function isBananaUnit(unitName: string): boolean {
  return BANANA_UNITS.has(unitName);
}

export const BANANA_NAME: GameNameKind = {
  field: "bananaName",
  units: BANANA_UNITS,
  messages: "Bananamond",
  keys: ["Bananamond"],
  shape: BANANA_NAME_SHAPE,
  owner: "BANANA",
  about: "its name in the banana collection",
  noName: "only a copy of a game banana has this name (an NPC's banana: set_npc_texts bananaName)",
};
