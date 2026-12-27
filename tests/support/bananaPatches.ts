/**
 * Operations of a patch for the tests of the bananas and of the characters: a banana, a monkey that talks, and
 * characters that give a banana.
 */

import type { JsonObject, JsonValue } from "../../core/formats/json.ts";

const SPECTATOR_BANANA = "caac45b7-7f79-4bd6-acc5-a2ca54551f64";
export const MINER = "f80add34-6e6f-41b8-86f3-74fc493447ef";

/** Cranky, in the Rhinodrome. He gives a banana, which is in his link "BananamondSub". */
export const CRANKY = "636d86f6-2f9e-4da6-8ca2-ec876283639e";

export const DECLARE_FLOOR: JsonObject = {
  operation: "appendDataEntry",
  file: "BananamondInfoList.alsarc.zs",
  member: "Race.ss__BananamondInfoList.bgyml",
  list: "Bananamond",
  copyWhere: { InfoType: "Floor" },
  set: { FloorNum: { $i32: 1101 } },
};

export const BANANA: JsonObject = {
  operation: "addBanana",
  map: "RaceLevelStage",
  copyOf: SPECTATOR_BANANA,
  idSeed: "banana",
  moveTo: { X: 228, Y: -292, Z: 105 },
  floor: 1101,
  name: "Banane dangereuse",
};

export const MONKEY: JsonObject = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: MINER,
  idSeed: "npc",
  moveTo: { X: 228, Y: -295, Z: 111 },
  line: "Attention, cette banane\npourrait faire crash le jeu",
  // The text is given in some languages. The other ones say "line".
  lines: { USen: "Careful, this banana\ncould crash the game", JPja: "このバナナは危ない" },
};

/** A miner of the Rhinodrome that gives a banana, after a conversation of three lines. */
export const BANANA_GIVER: JsonObject = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: MINER,
  idSeed: "giver",
  moveTo: { X: 228, Y: -295, Z: 111 },
  talk: "message",
  line: "I have a banana for you.",
  afterSwitch: { talk: "message", line: "Here, it is yours!" },
  thirdLine: { line: "You already had your banana." },
  givesBanana: true,
};

export const CRANKY_COPY: JsonObject = {
  operation: "copyObject",
  fromMap: "RaceLevelStage",
  fromList: "ObjectList",
  objectId: CRANKY,
  toMap: "RaceLevelStage",
  idSeed: "cranky",
  moveTo: { X: 228, Y: -295, Z: 118 },
};

export const CRANKYS_BANANA: JsonObject = { ...BANANA, idSeed: "banana-of-cranky", name: "Banane de Cranky", moveTo: { X: 228, Y: -292, Z: 121 } };
export const given = (operation: JsonObject, giver: string): JsonValue => ({ ...operation, givenBy: giver });
