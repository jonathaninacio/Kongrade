/**
 * The name of a checkpoint, as the map of the game shows it.
 */

import type { GameNameKind } from "./gameName.ts";
import type { TextShape } from "./textShape.ts";

/** The longest names among the 274 checkpoints of the game. */
const CHECKPOINT_NAME_SHAPE: TextShape = {
  lines: 1,
  length: {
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
  },
};

export const CHECKPOINT_NAME: GameNameKind = {
  field: "checkpointName",
  units: new Set(["CheckPoint", "CheckPointTmp"]),
  messages: "Location",
  keys: ["CheckPoint", "CheckPointTmp"],
  shape: CHECKPOINT_NAME_SHAPE,
  owner: "CHECKPOINT",
  about: "its name on the map",
  noName: "only a copy of a game checkpoint has this name",
};
