/**
 * A sublayer that holds a cannon, an environment and a banana, applied to the user's own game files.
 */

import assert from "node:assert/strict";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { asMods, sublayerText, turnedModatory } from "../support/sublayerTexts.ts";

const CANNON = { operation: "addReturnCannon", idSeed: "p2/cannon", position: { X: 5, Y: -20, Z: 0 }, rotationY: 90 };

const ENVIRONMENT = {
  operation: "copyObject",
  fromMap: "LakeLevelStage",
  fromList: "AreaList",
  objectId: "51333239-b0e7-4fc2-907f-4f5729b4e971",
  idSeed: "p3/default-environment",
  moveTo: { X: -60, Y: -100, Z: 0 },
  set: { "Scale.X": { $f32: 30 }, "Scale.Y": { $f32: 30 }, "Scale.Z": { $f32: 30 } },
};

/** A banana of the Lagoon. It becomes a new banana of the cave, which the player's save remembers. */
const BANANA = {
  operation: "addBanana",
  fromMap: "LakeLevelStage",
  copyOf: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
  idSeed: "p4/banana",
  moveTo: { X: 10, Y: -30, Z: 0 },
  name: "Deep down",
  names: { EUfr: "Tout en bas" },
  saveData: true,
  set: { "Rotate.X": { $f32: 0 }, "Rotate.Y": { $f32: 0 }, "Rotate.Z": { $f32: 0 } },
};

testOnGame("in game files: a sublayer adds its cannon, its environment and its banana", ({ romfs }) => {
  const result = applyBnzonPatches(asMods(turnedModatory(), sublayerText([CANNON, ENVIRONMENT, BANANA])), romfs);
  assert.ok(result.files.has("StageData/RaceLevelStage.alsarc.zs"));
  assert.ok(result.files.has("BananamondInfoList.alsarc.zs"), "the line of the banana");
  assert.ok(result.files.has("GameData/GameDataList.Product.320.byml.zs"), "the save case of the banana");
});
