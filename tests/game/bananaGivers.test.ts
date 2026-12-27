/**
 * The characters that give a banana, in the real rhinodrome: the patcher makes their actor, their dialogue and their
 * files.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyBnzonPatches, type ModToApply } from "../../core/bnzon/applyPatches.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonValue } from "../../core/formats/json.ts";
import { roomOf } from "../../core/formats/resourceSizeTable.ts";
import { actorPackGamePath } from "../../core/patcher/actors/gameActor.ts";
import { makeNpcActorFiles } from "../../core/patcher/actors/npcActorPack.ts";
import { makeBananaDialogueFile } from "../../core/patcher/dialogues/bananaDialogue.ts";
import {
  BANANA_PARAMETER_MODEL,
  makeBananaParameterFile,
  parameterFileGamePath,
  readBananaParameterModel,
} from "../../core/patcher/dialogues/parameterFiles.ts";
import { BANANA, BANANA_GIVER, DECLARE_FLOOR, given } from "../support/bananaPatches.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { linkedObjects } from "../support/jsonQuery.ts";
import {
  assertPreloadedOnce,
  installedOnRace,
  madeFile,
  madePathsIn,
  madeRaceMap,
  madeSizeTable,
  objectsOfAllScenarios,
  racePatchText,
} from "../support/madeFiles.ts";
import { present } from "../support/present.ts";

const MODEL = "Npc2AnimalTalkerMonkeyMiner";

testsOnGame("two characters of a mod that give a banana each", ({ romfs }) => {
  const second = { ...BANANA_GIVER, idSeed: "giver-2", moveTo: { X: 232, Y: -295, Z: 111 } };
  const bananaOfSecond = { ...BANANA, idSeed: "banana-2", name: "Seconde banane", givenBy: "giver-2" };
  const made = installedOnRace([DECLARE_FLOOR, BANANA_GIVER, second, given(BANANA, "giver"), bananaOfSecond], romfs);
  // The files of a mod have its mark in their names, so two mods never write the same file.
  const mark = present(/KongradeGiveBanana([0-9a-f]{8})\.bfevfl\.zs$/.exec(madePathsIn(made, "Event/EventFlow")[0] ?? "")?.[1]);
  const [dialogue, parameterFile, actor] = [`KongradeGiveBanana${mark}`, `KongradeBananaGiver${mark}`, `${MODEL}Kg${mark}`];

  test("the mod has one dialogue, one parameter file and one actor for all of them", () => {
    assert.deepEqual(madePathsIn(made, "Event/EventFlow"), [`Event/EventFlow/${dialogue}.bfevfl.zs`]);
    assert.deepEqual(madePathsIn(made, "Event/EvfcParam"), [parameterFileGamePath(parameterFile)]);
    assert.deepEqual(madePathsIn(made, "Pack/Actor"), [actorPackGamePath(actor)]);
  });

  test("these files are made from the ones of the game", () => {
    assert.deepEqual(madeFile(made, `Event/EventFlow/${dialogue}.bfevfl.zs`), makeBananaDialogueFile(romfs, dialogue));
    const parameters = makeBananaParameterFile(readBananaParameterModel(romfs), dialogue);
    assert.deepEqual(madeFile(made, parameterFileGamePath(parameterFile)), parameters);
    const { files } = makeNpcActorFiles(romfs, {
      gameActor: MODEL,
      actorName: actor,
      parameterFile: { name: parameterFile, data: parameters, model: BANANA_PARAMETER_MODEL },
      withoutSubActors: [],
    });
    assert.deepEqual(madeFile(made, actorPackGamePath(actor)), files.get(actorPackGamePath(actor)));
  });

  test("each giver has the actor of the mod, the class of the game's character, the parameter file and its banana", () => {
    const givers = objectsOfAllScenarios(madeRaceMap(made)).filter((object) => object["UnitConfigName"] === actor);
    assert.equal(givers.length, 2 * 3, "two givers in the three scenarios");
    for (const giver of givers) {
      assert.deepEqual([giver["ObjectName"], giver["ParameterClassName"], giver["EventFileParamPath"]], [actor, MODEL, parameterFile]);
      assert.equal(linkedObjects(giver, "BananamondSub").length, 1);
    }
  });

  test("each file has its room in memory, and each scenario loads them once", () => {
    const table = madeSizeTable(made);
    const needRoom = [
      `Event/EventFlow/${dialogue}.bfevfl`,
      `Pack/Actor/${actor}.pack`,
      `Actor/${actor}.al__Actor__ActorParam.bgyml`,
      `Component/EventFlow/${actor}.al__Actor__EventFlowParam.bgyml`,
      parameterFileGamePath(parameterFile),
    ];
    assert.deepEqual(needRoom.filter((path) => (roomOf(table, path) ?? 0) === 0), []);
    assertPreloadedOnce(made, [`Event/EventFlow/${dialogue}.dev.bfevfl`, parameterFileGamePath(parameterFile), `Pack/Actor/${actor}.pack`]);
  });
});

testOnGame("two mods with banana givers install together: each its own files, named from its idNamespace", ({ romfs }) => {
  const giverMod = (name: string, floor: number): ModToApply => {
    // The section of the game is copied. The first mod adds another one, which looks like it.
    const copyWhere = { InfoType: "Floor", FloorNum: { $i32: 1100 } };
    const declareFloor = { ...DECLARE_FLOOR, copyWhere, set: { FloorNum: { $i32: floor } } };
    const operations = [declareFloor, BANANA_GIVER, { ...BANANA, floor, givenBy: "giver" }];
    return { name, patch: parseBnzon(racePatchText(operations, { idNamespace: `test/${name}` })), assets: new Map() };
  };
  const made = applyBnzonPatches([giverMod("first", 1101), giverMod("second", 1102)], romfs);
  assert.deepEqual([madePathsIn(made, "Pack/Actor").length, madePathsIn(made, "Event/EventFlow").length], [2, 2]);
});

testOnGame("a banana giver needs its banana; the building-site Grumpy cannot be one, the Grumpy that talks can", ({ romfs }) => {
  assert.throws(
    () => installedOnRace([DECLARE_FLOOR, BANANA_GIVER], romfs),
    /the character "giver" gives a banana, but no banana of the patch is given by it/,
  );
  const building: JsonValue = { ...BANANA_GIVER, fromMap: "SoundLevelStage", copyOf: "9c3e9768-c8f9-4a63-a2f5-73a8fddfd607" };
  assert.throws(
    () => installedOnRace([DECLARE_FLOOR, building, given(BANANA, "giver")], romfs),
    /plays its own dialogue/,
  );
  const talking: JsonValue = { ...BANANA_GIVER, fromMap: "RushVersusStage", copyOf: "b6642439-9ab9-4c54-8d9b-a55da65b5e85" };
  const made = installedOnRace([DECLARE_FLOOR, talking, given(BANANA, "giver")], romfs);
  assert.match(madePathsIn(made, "Pack/Actor").join(), /^Pack\/Actor\/Npc2KongTalkerBossKongKg[0-9a-f]{8}\.pack/);
});
