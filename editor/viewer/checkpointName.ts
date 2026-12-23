/**
 * A checkpoint's name in a mod: the name the game's map shows for it. Its message is "<checkpoint Id>_CheckPoint" of its
 * map's places, "Glossary/LevelMsg/Develop/<map>/Location" ("_CheckPointTmp" for the game's other kind of checkpoint);
 * the patcher adds one for the copy ("checkpointName" of "copyObject", core/bnzon/applyPatch.ts).
 *
 * A name is one line of at most CHECKPOINT_NAME_LENGTH[language] characters, the tokens not counted: the longest of the
 * game's own 274 checkpoint names in that language (read 2026-12-22).
 */

import type { GameNameKind } from "./gameName.ts";
import type { GameLanguage } from "./gameTexts.ts";

/** The characters a checkpoint's name holds, at most, by language. */
const CHECKPOINT_NAME_LENGTH: Readonly<Record<GameLanguage, number>> = {
  USen: 36,
  EUen: 36,
  USfr: 37,
  EUfr: 37,
  USes: 36,
  EUes: 36,
  EUde: 36,
  EUit: 38,
  EUnl: 35,
  EUpl: 37,
  EUru: 35,
  USpt: 34,
  JPja: 19,
  KRko: 18,
  CNzh: 13,
  TWzh: 13,
  THth: 43,
};

export const CHECKPOINT_NAME: GameNameKind = {
  field: "checkpointName",
  units: new Set(["CheckPoint", "CheckPointTmp"]),
  messages: "Location",
  keys: ["CheckPoint", "CheckPointTmp"],
  shape: { lines: 1, length: CHECKPOINT_NAME_LENGTH },
  owner: "CHECKPOINT",
  about: "its name on the map",
  noName: "only a copy of a game checkpoint has this name",
};
