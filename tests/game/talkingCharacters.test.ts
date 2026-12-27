/**
 * The characters and the checkpoints that the patcher copies to the real rhinodrome: their texts, their links and their
 * actors.
 */

import assert from "node:assert/strict";
import type { PatchResult } from "../../core/bnzon/apply/patchRun.ts";
import type { JsonObject } from "../../core/formats/json.ts";
import { roomOf } from "../../core/formats/resourceSizeTable.ts";
import { msbtLabels } from "../../core/formats/texts/msbtLabels.ts";
import { msbtMessages } from "../../core/formats/texts/msbtMessages.ts";
import { makeNpcActorFiles } from "../../core/patcher/actors/npcActorPack.ts";
import { CRANKY, MINER } from "../support/bananaPatches.ts";
import { testOnGame } from "../support/gameFiles.ts";
import { namesOfLinks, objectAt } from "../support/jsonQuery.ts";
import {
  assertPreloadedOnce,
  installedOnRace,
  madeFile,
  madePathsIn,
  madeRaceMap,
  madeSizeTable,
  objectsOfAllScenarios,
  objectsOfFirstScenario,
} from "../support/madeFiles.ts";
import { labelSettings, LANGUAGE_COUNT, madeTextFile, RACE_TEXTS, textInEachLanguage, textInLanguage } from "../support/madeTexts.ts";
import { present } from "../support/present.ts";

/** The object that a patch put last in the first scenario. */
const lastObject = (made: PatchResult): JsonObject => objectAt(objectsOfFirstScenario(madeRaceMap(made)).at(-1));

/** A miner of the Rhinodrome that has a conversation in the place of its balloon. */
const CONVERSATION: JsonObject = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: MINER,
  idSeed: "npc-talks",
  moveTo: { X: 228, Y: -295, Z: 111 },
  talk: "message",
  set: { EventFileParamPath: "SimpleLookCameraTalk_LookCameraTalk" },
};

testOnGame("a copied checkpoint gets its name on the map it is put in, in every language; only a checkpoint can", ({ romfs }) => {
  const checkpoint: JsonObject = {
    operation: "copyObject",
    fromMap: "BranchLevelStage",
    fromScenario: 1,
    fromList: "ObjectList",
    objectId: "7db714e7-4d01-423b-aed8-e0c8b3c06195",
    toMap: "RaceLevelStage",
    scenarios: [1],
    toList: "ObjectList",
    idSeed: "pier",
    moveTo: { X: 228, Y: -292, Z: 105 },
    checkpointName: { name: "The Red Pier", names: { EUfr: "Le quai rouge" } },
  };
  const made = installedOnRace([checkpoint], romfs);
  const copy = lastObject(made);
  assert.equal(copy["UnitConfigName"], "CheckPoint");
  const label = `${String(copy["Id"])}_CheckPoint`;
  const names = textInEachLanguage(made, RACE_TEXTS.checkpoints, label);
  assert.equal(names.size, LANGUAGE_COUNT);
  for (const [language, name] of names) {
    assert.equal(name, language === "EUfr" ? "Le quai rouge" : "The Red Pier", language);
  }
  assert.ok(label in labelSettings(made, RACE_TEXTS.checkpoints));
  const twoLines = { ...checkpoint, checkpointName: { name: "Two\nlines" } };
  assert.throws(() => installedOnRace([twoLines], romfs), /checkpointName\.name must be printable/);
  const barrel = { ...checkpoint, fromMap: "WildLevelStage", objectId: "5b455800-65b7-4daf-882f-8ddd8bdc7143" };
  assert.throws(() => installedOnRace([barrel], romfs), /the copy is not a checkpoint/);
});

testOnGame("a character of another map talks in the rhinodrome: one balloon, and the three of a two-balloon villager", ({ romfs }) => {
  const fromBranch: JsonObject = { operation: "addTalkingNpc", map: "RaceLevelStage", fromMap: "BranchLevelStage", moveTo: { X: 0, Y: 0, Z: 0 } };
  const zebra = { ...fromBranch, copyOf: "ef862462-54ed-4d29-911e-20d2d943c3c8", idSeed: "zebra", line: "From Branch!" };
  const villager = {
    ...fromBranch,
    copyOf: "b855c4bc-f733-43e0-9557-e768a5849a71",
    idSeed: "villager",
    line: "First",
    moreBalloons: [{ key: "SwitchLow", line: "Low" }, { key: "SwitchHigh", line: "High", lines: { EUfr: "Haut" } }],
  };
  const made = installedOnRace([zebra, villager], romfs);
  const copies = objectsOfFirstScenario(madeRaceMap(made)).slice(-2);
  assert.deepEqual(copies.map((copy) => copy["UnitConfigName"]), ["Npc2AnimalTalkerZebra", "Npc2VoxelTalkerRandom"]);
  // The lines are in the file of texts of the rhinodrome, not in the one of the map that the characters come from.
  const balloon = `${String(copies[1]?.["Id"])}_TalkBalloon`;
  const said = (language: string, label: string): string => textInLanguage(made, language, RACE_TEXTS.characters, label);
  assert.deepEqual(["", "_SwitchLow", "_SwitchHigh"].map((end) => said("USen", balloon + end)), ["First", "Low", "High"]);
  assert.equal(said("EUfr", `${balloon}_SwitchHigh`), "Haut");
});

testOnGame("a balloon NPC of the rhinodrome made a conversation: its line takes the settings of one of the map's conversations", ({ romfs }) => {
  const talking = { ...CONVERSATION, line: "First page.\n\nSecond page.", afterSwitch: { talk: "message", line: "After." } };
  const made = installedOnRace([talking], romfs);
  const copy = lastObject(made);
  assert.equal(copy["EventFileParamPath"], "SimpleLookCameraTalk_LookCameraTalk");
  // ⚠️ The dialogue reads this file of texts. A line written in another one is shown as "LabelNotFound" by the game.
  const texts = madeTextFile(made, "USen", RACE_TEXTS.characters);
  const labels = msbtLabels(texts);
  const line = `${String(copy["Id"])}_TalkMessage`;
  assert.ok(labels.has(`${line}_SwitchOn`));
  const units = present(msbtMessages(texts)[present(labels.get(line))]);
  assert.ok(units.join(",").includes("14,0,4,0"), "its two pages, with the game's page code");
});

testOnGame("a conversation's third line goes to the first line's message file, in every language, with its settings", ({ romfs }) => {
  const talking = {
    ...CONVERSATION,
    line: "I have a banana for you.",
    afterSwitch: { talk: "message", line: "Here, it is yours!" },
    thirdLine: { line: "You already had your banana.", lines: { EUfr: "Tu as déjà eu ta banane." } },
  };
  const made = installedOnRace([talking], romfs);
  const id = String(lastObject(made)["Id"]);
  const lines = textInEachLanguage(made, RACE_TEXTS.characters, `${id}_Third`);
  assert.equal(lines.size, LANGUAGE_COUNT);
  for (const [language, line] of lines) {
    assert.equal(line, language === "EUfr" ? "Tu as déjà eu ta banane." : "You already had your banana.", language);
  }
  const settings = labelSettings(made, RACE_TEXTS.characters);
  assert.deepEqual(settings[`${id}_Third`], present(settings[`${id}_TalkMessage`]), "the third line has the first line's settings");
  assert.ok(made.report.some((line) => line.includes("3 lines")), "the report counts the third line");
});

testOnGame("the plain Void without its flying pod: an actor of the mod in its placement, its rooms and its preload line", ({ romfs }) => {
  const gameActor = "Npc2KongTalkerVoid";
  const withoutSubActors = ["Npc2KongTalkerVoidPod"];
  const standing: JsonObject = {
    operation: "addTalkingNpc",
    map: "RaceLevelStage",
    fromMap: "IslandLevelStage",
    copyOf: "1f2b78ad-1a58-4a8f-b3ff-545882ef586a",
    idSeed: "void",
    moveTo: { X: 228, Y: -295, Z: 111 },
    line: "Standing!",
    remove: ["Links"],
    withoutSubActors,
  };
  const made = installedOnRace([standing], romfs);
  const [pack = "", ...others] = madePathsIn(made, "Pack/Actor");
  assert.deepEqual(others, []);
  const actor = present(/^Pack\/Actor\/(Npc2KongTalkerVoidKg[0-9a-f]{8})\.pack\.zs$/.exec(pack)?.[1]);
  // Its dialogue stays the one of the game's Void: it has none of the files of a character that gives a banana.
  assert.deepEqual([...madePathsIn(made, "Event/EventFlow"), ...madePathsIn(made, "Event/EvfcParam")], []);
  const expected = makeNpcActorFiles(romfs, { gameActor, actorName: actor, parameterFile: null, withoutSubActors });
  assert.deepEqual(madeFile(made, pack), expected.files.get(pack));

  const copies = objectsOfAllScenarios(madeRaceMap(made)).filter((object) => object["UnitConfigName"] === actor);
  assert.equal(copies.length, 3, "in the three scenarios");
  for (const copy of copies) {
    assert.deepEqual([copy["ObjectName"], copy["ParameterClassName"], copy["EventFileParamPath"]], [actor, gameActor, "VoidKongIslandLevel2"]);
  }
  const table = madeSizeTable(made);
  const needRoom = [
    `Pack/Actor/${actor}.pack`,
    `Actor/${actor}.al__Actor__ActorParam.bgyml`,
    `Component/SubActor/${actor}.al__Actor__SubActorParam.bgyml`,
  ];
  assert.deepEqual(needRoom.filter((path) => (roomOf(table, path) ?? 0) === 0), []);
  assertPreloadedOnce(made, [`Pack/Actor/${actor}.pack`]);
  assert.ok(made.report.some((line) => line.includes(`actor ${actor}, without Npc2KongTalkerVoidPod`)));
});

testOnGame("a talking character's copy leaves out the fields its operation takes away: all its links, or one of them", ({ romfs }) => {
  const copyOfCranky = (idSeed: string, remove: readonly string[]): JsonObject => ({
    operation: "addTalkingNpc",
    map: "RaceLevelStage",
    copyOf: CRANKY,
    idSeed,
    moveTo: { X: 0, Y: 0, Z: 0 },
    line: "Hello!",
    remove,
  });
  const made = installedOnRace([copyOfCranky("all", []), copyOfCranky("none", ["Links"]), copyOfCranky("one", ["Links.BananamondSub"])], romfs);
  const [all, none, one] = objectsOfFirstScenario(madeRaceMap(made)).slice(-3);
  assert.ok(namesOfLinks(all).includes("BananamondSub"), "the game's Cranky holds his banana");
  assert.equal(none?.["Links"], undefined);
  assert.deepEqual(namesOfLinks(one), namesOfLinks(all).filter((name) => name !== "BananamondSub"));
  assert.ok(namesOfLinks(one).length > 0);
});
