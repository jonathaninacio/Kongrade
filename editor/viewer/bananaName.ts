/**
 * A banana's name in a mod: the name the game's banana collection shows for it, in every language of the game (a name of
 * the game: editor/viewer/gameName.ts). A copy of a game banana starts with that banana's names (its message
 * "<banana Id>_Bananamond" of its map's banana names, "Glossary/LevelMsg/Develop/<map>/Bananamond"); the patcher adds
 * the banana as a new collectable with these names ("addBanana", core/bnzon/applyPatch.ts).
 *
 * A name is one line of at most BANANA_NAME_LENGTH[language] characters, the tokens not counted: the longest of the
 * game's own 763 banana names in that language (read 2026-12-06).
 */

import type { GameNameKind } from "./gameName.ts";
import type { GameLanguage, TextShape } from "./gameTexts.ts";

/** The characters a banana's name holds, at most, by language: the longest of the game's own banana names in it. */
export const BANANA_NAME_LENGTH: Readonly<Record<GameLanguage, number>> = {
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
};

export const BANANA_NAME_SHAPE: TextShape = { lines: 1, length: BANANA_NAME_LENGTH };

/**
 * The units of the game's collectable bananas: the only ones the banana lists name (read in the 234 maps, 2026-12-06).
 * Others whose name starts the same way are not in the collection: BananamondDummy and BananamondMainDummy (scenery),
 * BananamondChip and BananamondChipRandomPut (chips), Bananamond__AttackableArea, the DemoActorBananamond… of the
 * cutscenes, and BananamondSubTutorialEmerush (the Emerush mode's).
 */
export const BANANA_UNITS: ReadonlySet<string> = new Set(["Bananamond", "BananamondBoss", "BananamondSub", "BananamondSubHang"]);

/** True when a game element is a collectable banana (one of `BANANA_UNITS`). */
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
