/**
 * The bananas that the patcher adds to the real rhinodrome: their line in the list of bananas, their name, and who
 * holds them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { BANANA, CRANKY, CRANKY_COPY, CRANKYS_BANANA, DECLARE_FLOOR, given, MONKEY } from "../support/bananaPatches.ts";
import { testOnGame, testsOnGame } from "../support/gameFiles.ts";
import { jsonAt, linkedObjects, objectAt, objectsAt } from "../support/jsonQuery.ts";
import { gameRaceMap, installedOnRace, madeBananaList, madeRaceMap, objectsOfAllScenarios, objectsOfFirstScenario } from "../support/madeFiles.ts";
import { labelSettings, LANGUAGE_COUNT, RACE_TEXTS, textInEachLanguage } from "../support/madeTexts.ts";
import { present } from "../support/present.ts";

/** The switch that the banana of the game's Cranky turns on. */
const SWITCH_OF_CRANKY = "0f9b06c6-9a71-45dc-8418-e970269a2ab4";

testOnGame("a banana needs its floor section in the banana list", ({ romfs }) => {
  assert.throws(() => installedOnRace([BANANA], romfs), /no banana list has a section for floor 1101/);
});

testsOnGame("a banana and a talking character in the real rhinodrome", ({ romfs }) => {
  const made = installedOnRace([DECLARE_FLOOR, BANANA, MONKEY], romfs);
  const [banana, character] = objectsOfFirstScenario(madeRaceMap(made)).slice(-2);
  const nameOfBanana = `${String(banana?.["Id"])}_Bananamond`;
  const lineOfCharacter = `${String(character?.["Id"])}_TalkBalloon`;

  test("both are at the end of the objects of the map", () => {
    assert.deepEqual([banana?.["UnitConfigName"], character?.["UnitConfigName"]], ["BananamondSub", "Npc2AnimalTalkerMonkeyMiner"]);
  });

  test("the banana ends the list of the bananas, after the section of its floor", () => {
    const [section, line] = madeBananaList(made).slice(-2);
    assert.deepEqual(section, { BananamondNum: { $i32: 0 }, FloorNum: { $i32: 1101 }, InfoType: "Floor" });
    assert.deepEqual([line?.["ObjId"], line?.["Label"], line?.["Guid"]], [banana?.["Id"], nameOfBanana, banana?.["Guid"]]);
  });

  test("the name of the banana and the line of the character are in every language", () => {
    const names = textInEachLanguage(made, RACE_TEXTS.bananas, nameOfBanana);
    const lines = textInEachLanguage(made, RACE_TEXTS.characters, lineOfCharacter);
    assert.deepEqual([names.size, lines.size], [LANGUAGE_COUNT, LANGUAGE_COUNT]);
    assert.deepEqual([...new Set(names.values())], [BANANA["name"]]);
    for (const [language, line] of lines) {
      assert.equal(line, jsonAt(MONKEY, "lines", language) ?? MONKEY["line"], language);
    }
  });

  test("both texts have their settings, and the report says so", () => {
    assert.ok(nameOfBanana in labelSettings(made, RACE_TEXTS.bananas));
    assert.ok(lineOfCharacter in labelSettings(made, RACE_TEXTS.characters));
    assert.ok(made.report.some((line) => line.includes("SimpleNpcEvent.ss__MalsAttributesExporterParam.bgyml")));
  });
});

testOnGame("a banana copied from another map lives in the map it is put in, its name with that map's, by language", ({ romfs }) => {
  const bananaOfLagoon: JsonObject = {
    ...BANANA,
    fromMap: "LakeLevelStage",
    copyOf: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
    name: "A banana from the lagoon",
    names: { EUfr: "Une banane du lagon" },
  };
  const made = installedOnRace([DECLARE_FLOOR, bananaOfLagoon], romfs);
  const line = present(madeBananaList(made).at(-1));
  assert.deepEqual([line["Stage"], line["Mstxt"]], ["RaceLevelStage", `${RACE_TEXTS.bananas}.mstxt`]);
  for (const [language, name] of textInEachLanguage(made, RACE_TEXTS.bananas, String(line["Label"]))) {
    assert.equal(name, language === "EUfr" ? "Une banane du lagon" : "A banana from the lagoon", language);
  }
});

testsOnGame("bananas given by characters", ({ romfs }) => {
  const free = objectsOfAllScenarios(madeRaceMap(installedOnRace([DECLARE_FLOOR, MONKEY, CRANKY_COPY, BANANA, CRANKYS_BANANA], romfs)));
  const made = installedOnRace([DECLARE_FLOOR, MONKEY, CRANKY_COPY, given(BANANA, "npc"), given(CRANKYS_BANANA, "cranky")], romfs);
  const objects = objectsOfAllScenarios(madeRaceMap(made));
  const bananasIn = (list: readonly JsonObject[], name: string): readonly JsonObject[] =>
    list.filter((object) => object["comment"] === `MOD: banana "${name}"`);
  const [freeBanana] = bananasIn(free, "Banane dangereuse");
  const [freeBananaOfCranky] = bananasIn(free, "Banane de Cranky");
  const crankysIn = (list: readonly JsonObject[]): readonly JsonObject[] =>
    list.filter((object) => object["UnitConfigName"] === "Npc2KongTalkerCrankyKong" && object["Id"] !== CRANKY);

  test("a given banana is not in the list of the map", () => {
    assert.ok(freeBanana !== undefined && freeBananaOfCranky !== undefined, "without its giver, it is there");
    assert.deepEqual([bananasIn(objects, "Banane dangereuse"), bananasIn(objects, "Banane de Cranky")], [[], []]);
  });

  test("a character that held none has the banana in its link, as the characters of the game that give one", () => {
    const [heldInGame] = linkedObjects(objectsOfAllScenarios(gameRaceMap(romfs)).find((object) => object["Id"] === CRANKY), "BananamondSub");
    const holders = objects.filter((object) =>
      object["UnitConfigName"] === "Npc2AnimalTalkerMonkeyMiner" && String(object["comment"]).startsWith("MOD:"));
    assert.ok(holders.length > 0);
    for (const holder of holders) {
      const held = linkedObjects(holder, "BananamondSub");
      assert.deepEqual(held, [{ ...freeBanana, LinkType: "Normal", LinkLabel: present(heldInGame)["LinkLabel"] }]);
    }
  });

  test("the copy of Cranky holds the new banana as he held his own, and keeps his other links", () => {
    const linksOfFree = objectAt(crankysIn(free)[0], "Links");
    const [ownBanana] = objectsAt(linksOfFree, "BananamondSub");
    const holders = crankysIn(objects);
    assert.ok(ownBanana !== undefined && holders.length > 0);
    const held = { ...freeBananaOfCranky, LinkType: ownBanana["LinkType"], LinkLabel: ownBanana["LinkLabel"], Links: ownBanana["Links"] };
    for (const holder of holders) {
      assert.deepEqual(holder["Links"], { ...linksOfFree, BananamondSub: [held] });
    }
  });

  test("the switch that his banana turns on is the one that his dialogue reads, and not the one of the game's Cranky", () => {
    for (const holder of crankysIn(objects)) {
      const [turnedOn] = linkedObjects(linkedObjects(holder, "BananamondSub")[0], "SwitchDeadOn");
      const [readByDialogue] = linkedObjects(holder, "SwitchEventChange");
      assert.ok(turnedOn !== undefined && readByDialogue !== undefined);
      assert.deepEqual([readByDialogue["Id"], readByDialogue["Guid"]], [turnedOn["Id"], turnedOn["Guid"]]);
      assert.notEqual(turnedOn["Id"], SWITCH_OF_CRANKY);
    }
  });

  test("both bananas have their line in the list of bananas, and the report says who gives them", () => {
    const listed = madeBananaList(made).map((line) => line["ObjId"]);
    assert.ok(listed.includes(freeBanana?.["Id"]) && listed.includes(freeBananaOfCranky?.["Id"]));
    assert.equal(made.report.filter((line) => line.includes("given by the character")).length, 2);
  });
});

testOnGame("a banana is given only by a character added earlier, in the same scenarios", ({ romfs }) => {
  assert.throws(
    () => installedOnRace([DECLARE_FLOOR, MONKEY, given(BANANA, "nobody")], romfs),
    /no earlier operation of this patch added a character with the seed "nobody"/,
  );
  const [holder, banana] = [{ ...MONKEY, scenarios: [1] }, { ...BANANA, givenBy: "npc", scenarios: [2] }];
  assert.throws(() => installedOnRace([DECLARE_FLOOR, holder, banana], romfs), /must be in the same scenarios/);
});
