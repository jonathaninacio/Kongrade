/**
 * A banana and a talking character added to the real RaceLevelStage map: map objects, banana list line in the right
 * floor section, texts in every language, text attributes and their room in the size table.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBnzonPatch } from "../../core/bnzon/applyPatch.ts";
import { applyBnzonPatches } from "../../core/bnzon/applyPatches.ts";
import { THIRD_LINE_SUFFIX } from "../../core/bnzon/bnzonTypes.ts";
import { BANANA_DIALOGUE_LINES, makeBananaDialogueFile } from "../../core/patcher/bananaDialogue.ts";
import { BANANA_PARAMETER_MODEL, makeBananaParameterFile, parameterFileGamePath, readBananaParameterModel } from "../../core/patcher/bananaParameterFile.ts";
import { actorPackGamePath, makeNpcActorFiles } from "../../core/patcher/npcActorPack.ts";
import { readAsb } from "../../core/formats/asb.ts";
import { readBfres } from "../../core/formats/bfres.ts";
import { readShaderParams } from "../../core/formats/bfresEdit.ts";
import { readResourceSizeTable, roomOf } from "../../core/formats/resourceSizeTable.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { isBymlArray, isBymlHash, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { msbtLabels, msbtMessages, readMsbt } from "../../core/formats/msbt.ts";
import { readSarc } from "../../core/formats/sarc.ts";
import { writeStl } from "../../core/formats/stl.ts";
import { decompressZstd } from "../../core/formats/zstd.ts";
import { encodeTaggedValue, type TaggedJson } from "../../core/bnzon/taggedValue.ts";
import { valueAt } from "../support/bymlQuery.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const SPECTATOR_BANANA = "caac45b7-7f79-4bd6-acc5-a2ca54551f64";
const MINER = "f80add34-6e6f-41b8-86f3-74fc493447ef";
/** The game's Cranky of the rhinodrome: a banana giver, his banana in his "BananamondSub" link. */
const CRANKY = "636d86f6-2f9e-4da6-8ca2-ec876283639e";

function patchText(operations: TaggedJson[], idNamespace = "test/banana"): string {
  return JSON.stringify({
    format: "bnzon",
    formatVersion: 1,
    recompVersion: "0.5.1+44ba6b1",
    game: "Donkey Kong Bananza",
    gameVersion: "3.2.0",
    tool: "test",
    name: "test",
    author: "test",
    idNamespace,
    map: "RaceLevelStage",
    scenario: 1,
    operations,
  });
}

/** A closed box between two corners, as triangles. */
function boxTriangles([x0, y0, z0]: readonly number[], [x1, y1, z1]: readonly number[]): Float32Array {
  const [a, b, c, d, e, f] = [x0 ?? 0, y0 ?? 0, z0 ?? 0, x1 ?? 0, y1 ?? 0, z1 ?? 0];
  const faces: number[][][] = [
    [[a, b, f], [d, b, f], [d, e, f], [a, e, f]],
    [[d, b, c], [a, b, c], [a, e, c], [d, e, c]],
    [[d, b, f], [d, b, c], [d, e, c], [d, e, f]],
    [[a, b, c], [a, b, f], [a, e, f], [a, e, c]],
    [[a, e, f], [d, e, f], [d, e, c], [a, e, c]],
    [[a, b, c], [d, b, c], [d, b, f], [a, b, f]],
  ];
  return new Float32Array(faces.flatMap(([p = [], q = [], r = [], t = []]) => [...p, ...q, ...r, ...p, ...r, ...t]));
}

const declareFloor: TaggedJson = {
  operation: "appendDataEntry",
  file: "BananamondInfoList.alsarc.zs",
  member: "Race.ss__BananamondInfoList.bgyml",
  list: "Bananamond",
  copyWhere: { InfoType: "Floor" },
  set: { FloorNum: { $i32: 1101 } },
};
const banana: TaggedJson = {
  operation: "addBanana",
  map: "RaceLevelStage",
  copyOf: SPECTATOR_BANANA,
  idSeed: "banana",
  moveTo: { X: 228, Y: -292, Z: 105 },
  floor: 1101,
  name: "Banane dangereuse",
};
const npc: TaggedJson = {
  operation: "addTalkingNpc",
  map: "RaceLevelStage",
  copyOf: MINER,
  idSeed: "npc",
  moveTo: { X: 228, Y: -295, Z: 111 },
  line: "Attention, cette banane\npourrait faire crash le jeu",
  // Its own text in some languages; the others say "line".
  lines: { USen: "Careful, this banana\ncould crash the game", JPja: "このバナナは危ない" },
};

test("banana names and balloon lines are checked when the patch is read", () => {
  assert.throws(() => parseBnzon(patchText([{ ...(banana as object), name: "Two\nlines" }])), /printable text/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), line: "a\nb\nc" }])), /a balloon has 1 or 2 lines/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), line: "x".repeat(39) }])), /a balloon has 1 or 2 lines/);
  const conversation = { ...(npc as object), talk: "message", messageModel: "x_TalkMessage" };
  assert.throws(
    () => parseBnzon(patchText([{ ...conversation, line: "a", afterSwitch: { line: "x".repeat(39) } }])),
    /afterSwitch\.line: a balloon has 1 or 2 lines/,
  );
  assert.doesNotThrow(() => parseBnzon(patchText([{ ...conversation, line: "a\nb\nc\n\nd" }])));
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), lines: { XXzz: "a" } }])), /"XXzz" is not a language of the game/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), lines: { EUfr: "x".repeat(39) } }])), /lines\.EUfr: a balloon has 1 or 2 lines/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), lines: { EUfr: "" } }])), /lines\.EUfr must be a text/);
  assert.throws(() => parseBnzon(patchText([{ ...conversation, line: "a\nb\nc\nd" }])), /a conversation has 1 to 6 pages/);
  assert.doesNotThrow(() => parseBnzon(patchText([{ ...conversation, line: Array.from({ length: 6 }, () => "x".repeat(44)).join("\n\n") }])));
  assert.throws(() => parseBnzon(patchText([{ ...conversation, line: "a", lines: { JPja: "あ".repeat(27) } }])), /lines\.JPja: a conversation has .* at most 26 characters/);
  // Each language its own length, as the editor's fields (Thai 52, Japanese 20), the [[…]] tokens not counted.
  assert.doesNotThrow(() => parseBnzon(patchText([{ ...(npc as object), lines: { THth: "ก".repeat(52), JPja: "あ".repeat(20) } }])));
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), lines: { THth: "ก".repeat(53) } }])), /lines\.THth: a balloon has 1 or 2 lines of at most 52/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), lines: { JPja: "あ".repeat(21) } }])), /lines\.JPja: a balloon has 1 or 2 lines of at most 20/);
  assert.doesNotThrow(() => parseBnzon(patchText([{ ...(npc as object), line: `[[0.3:0002]]${"x".repeat(38)}[[0.3:ffff]]` }])));
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), moreBalloons: [{ key: "SwitchLow", lines: { THth: "ก".repeat(53) }, line: "a" }] }])), /moreBalloons\[0\]\.lines\.THth/);
});

test("a conversation's third line is read and checked as a conversation, and only a conversation has one", () => {
  const conversation = { ...(npc as object), talk: "message", messageModel: "x_TalkMessage", line: "a" };
  const read = parseBnzon(patchText([{ ...conversation, thirdLine: { line: "Third.", lines: { EUfr: "Troisième." } } }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.thirdLine, { line: "Third.", lines: { EUfr: "Troisième." } });
  const without = parseBnzon(patchText([conversation])).operations[0];
  assert.ok(without?.operation === "addTalkingNpc" && without.thirdLine === null);
  assert.doesNotThrow(() => parseBnzon(patchText([{ ...conversation, thirdLine: { line: "a\nb\nc\n\nd" } }])));
  assert.throws(() => parseBnzon(patchText([{ ...conversation, thirdLine: { line: "a\nb\nc\nd" } }])), /thirdLine\.line: a conversation has 1 to 6 pages/);
  assert.throws(() => parseBnzon(patchText([{ ...conversation, thirdLine: "Third." }])), /thirdLine must be an object/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), thirdLine: { line: "Third." } }])), /only a conversation \(talk "message"\) has a third line/);
});

test("a talking character's fields to take away are read as field paths", () => {
  const read = parseBnzon(patchText([{ ...(npc as object), remove: ["Links", "Links.SwitchSaveAppear"] }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.remove, [["Links"], ["Links", "SwitchSaveAppear"]]);
  const plain = parseBnzon(patchText([npc])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && plain.remove.length === 0);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), remove: "Links" }])), /remove must be a list of texts/);
});

test("a talking character's sub-actors to leave out are read; the patcher chooses its actor", () => {
  const read = parseBnzon(patchText([{ ...(npc as object), withoutSubActors: ["Npc2KongTalkerVoidPod"] }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.withoutSubActors, ["Npc2KongTalkerVoidPod"]);
  const plain = parseBnzon(patchText([npc])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && plain.withoutSubActors.length === 0);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), withoutSubActors: "Pod" }])), /withoutSubActors must be a list of texts/);
  assert.throws(() => parseBnzon(patchText([{ ...(npc as object), withoutSubActors: ["Pod", "Pod"] }])), /names a sub-actor twice/);
  // A silhouette of the author's own.
  const silhouetted = (silhouette: TaggedJson, more: object = {}): TaggedJson => ({ ...(npc as object), silhouette, ...more });
  const shaped = parseBnzon(patchText([silhouetted({ models: ["a/one.stl", "two.STL"] })])).operations[0];
  assert.ok(shaped?.operation === "addTalkingNpc");
  assert.deepEqual(shaped.silhouette, { models: ["a/one.stl", "two.STL"] });
  assert.ok(plain?.operation === "addTalkingNpc" && plain.silhouette === null);
  assert.throws(() => parseBnzon(patchText([silhouetted("one.stl")])), /silhouette must be an object/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: [] })])), /at least one STL/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["../one.stl"] })])), /models/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["one.obj"] })])), /must be an STL file/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["one.stl", "one.stl"] })])), /names a file twice/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["one.stl"], gameBody: "kept" })])), /gameBody is not known/);
  assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["one.stl"] }, { withoutSubActors: ["Pod"] })])), /cannot be used together/);
  for (const field of ["UnitConfigName", "ObjectName", "ParameterClassName", "UnitConfig.ParameterConfigName"]) {
    assert.throws(() => parseBnzon(patchText([silhouetted({ models: ["one.stl"] }, { set: { [field]: "Other" } })])), /with a silhouette of the mod/);
  }
  assert.throws(
    () => parseBnzon(patchText([{ ...(npc as object), withoutSubActors: ["Pod"], set: { ObjectName: "Other" } }])),
    /the patcher chooses "ObjectName" of a character without some of its sub-actors/,
  );
});

test("the character that gives a banana is read when the patch is read", () => {
  const given = parseBnzon(patchText([{ ...(banana as object), givenBy: "npc" }])).operations[0];
  assert.ok(given?.operation === "addBanana" && given.givenBy === "npc");
  const placed = parseBnzon(patchText([banana])).operations[0];
  assert.ok(placed?.operation === "addBanana" && placed.givenBy === null);
  assert.throws(() => parseBnzon(patchText([{ ...(banana as object), givenBy: 3 }])), /givenBy/);
});

/** A miner of the rhinodrome that gives a banana: a conversation of three lines. */
const bananaGiver: TaggedJson = {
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

test("a banana giver is a conversation of three lines, and the patcher chooses its actor and parameter file", () => {
  const read = parseBnzon(patchText([bananaGiver])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc" && read.givesBanana);
  const plain = parseBnzon(patchText([npc])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && !plain.givesBanana);
  const without = (key: string): TaggedJson => Object.fromEntries(Object.entries(bananaGiver as object).filter(([name]) => name !== key)) as TaggedJson;
  for (const broken of [without("thirdLine"), without("afterSwitch"), { ...(bananaGiver as object), afterSwitch: { line: "Here!" } }, { ...(npc as object), givesBanana: true }]) {
    assert.throws(() => parseBnzon(patchText([broken])), /givesBanana: a banana giver talks by conversation/);
  }
  for (const field of ["UnitConfigName", "ObjectName", "EventFileParamPath"]) {
    assert.throws(() => parseBnzon(patchText([{ ...(bananaGiver as object), set: { [field]: "Other" } }])), new RegExp(`the patcher chooses "${field}"`));
  }
});

test("the third line has the label the banana dialogue says", () => {
  assert.equal(THIRD_LINE_SUFFIX, BANANA_DIALOGUE_LINES.alreadyGiven);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("a banana and a talking character in the real rhinodrome", { skip: configured.skipReason }, () => {});
} else {
  const romfs = configured.romfs;
  test("a banana needs its floor section in the banana list", () => {
    assert.throws(() => applyBnzonPatch(parseBnzon(patchText([banana])), romfs), /no banana list has a section for floor 1101/);
  });

  test("a banana and a talking character in the real rhinodrome", () => {
    const result = applyBnzonPatch(parseBnzon(patchText([declareFloor, banana, npc])), romfs);
    const read = (path: string, member: string | null): TaggedJson => {
      const stored = result.files.get(path);
      assert.ok(stored !== undefined, path);
      const data = path.endsWith(".zs") ? decompressZstd(stored) : stored;
      const document = member === null ? data : readSarc(data).files.get(member);
      assert.ok(document !== undefined, member ?? path);
      const root = readByml(document).root;
      assert.ok(root !== null);
      return encodeTaggedValue(root);
    };
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const lastObjects = (scenario: number): [TaggedJson, TaggedJson] => {
      const list = valueAt(map, `${scenario}.ObjectList`);
      assert.ok(Array.isArray(list) && list.length >= 2);
      return [list[list.length - 2] ?? null, list[list.length - 1] ?? null];
    };
    const [bananaObject, npcObject] = lastObjects(0);
    assert.ok(typeof bananaObject === "object" && bananaObject !== null && !Array.isArray(bananaObject));
    assert.ok(typeof npcObject === "object" && npcObject !== null && !Array.isArray(npcObject));
    assert.equal(bananaObject["UnitConfigName"], "BananamondSub");
    assert.equal(npcObject["UnitConfigName"], "Npc2AnimalTalkerMonkeyMiner");
    const bananaId = bananaObject["Id"];
    const npcId = npcObject["Id"];
    assert.ok(typeof bananaId === "string" && typeof npcId === "string");

    const lines = read("BananamondInfoList.alsarc.zs", "Race.ss__BananamondInfoList.bgyml");
    const list = typeof lines === "object" && lines !== null && !Array.isArray(lines) ? lines["Bananamond"] : null;
    assert.ok(Array.isArray(list));
    const last = list[list.length - 1];
    const beforeLast = list[list.length - 2];
    assert.ok(typeof last === "object" && last !== null && !Array.isArray(last));
    assert.equal(last["ObjId"], bananaId);
    assert.equal(last["Label"], `${bananaId}_Bananamond`);
    assert.equal(last["Guid"], bananaObject["Guid"]);
    assert.deepEqual(beforeLast, { BananamondNum: { $i32: 0 }, FloorNum: { $i32: 1101 }, InfoType: "Floor" });

    const archives = [...result.files.keys()].filter((path) => path.startsWith("Mals/"));
    assert.equal(archives.length, 17, "one message archive per language");
    for (const archive of archives) {
      const members = readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array())).files;
      const textOf = (member: string, label: string): string => {
        const file = readMsbt(members.get(member) ?? new Uint8Array());
        const index = msbtLabels(file).get(label);
        assert.ok(index !== undefined, `${archive}: ${label}`);
        return String.fromCharCode(...(msbtMessages(file)[index] ?? []));
      };
      assert.equal(textOf("Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond.msbt", `${bananaId}_Bananamond`), "Banane dangereuse");
      const language = /^Mals\/(\w{4})\./.exec(archive)?.[1];
      const said = language === "USen" ? "Careful, this banana\ncould crash the game" : language === "JPja" ? "このバナナは危ない" : "Attention, cette banane\npourrait faire crash le jeu";
      assert.equal(textOf("StageMsg/RaceLevelStage/SimpleNpcEvent.msbt", `${npcId}_TalkBalloon`), said, archive);
    }
    for (const [file, label] of [
      ["Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond", `${bananaId}_Bananamond`],
      ["StageMsg/RaceLevelStage/SimpleNpcEvent", `${npcId}_TalkBalloon`],
    ] as const) {
      const attributes = read(`Event/MalsAttributesExporterParam/${file}.ss__MalsAttributesExporterParam.bgyml`, null);
      assert.ok(typeof attributes === "object" && attributes !== null && !Array.isArray(attributes));
      const labels = attributes["LabelList"];
      assert.ok(typeof labels === "object" && labels !== null && !Array.isArray(labels) && label in labels, label);
    }
    assert.ok(result.report.some((line) => line.includes("SimpleNpcEvent.ss__MalsAttributesExporterParam.bgyml")));
  });
}

if (!("skipReason" in configured)) {
  test("with saveData, the banana gets its cases in the save data list, and the sizes grow by the fitted rules", () => {
    const withSave: TaggedJson = { ...(banana as object), saveData: true };
    const result = applyBnzonPatch(parseBnzon(patchText([declareFloor, withSave])), configured.romfs);
    const listPath = "GameData/GameDataList.Product.320.byml.zs";
    const before = readByml(configured.romfs.readFile(listPath)).root;
    const after = readByml(decompressZstd(result.files.get(listPath) ?? new Uint8Array())).root;
    assert.ok(before !== null && after !== null);
    const count = (root: typeof before, table: string): number => {
      const list = valueAt(root, `Data.${table}`);
      return Array.isArray(list) ? list.length : -1;
    };
    assert.equal(count(after, "Bool"), count(before, "Bool") + 5, "5 new cases");
    assert.equal(count(after, "Struct"), count(before, "Struct") + 1, "1 new small structure");
    const word = (value: TaggedJson): number => {
      assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
      const number = value["$i32"] ?? value["$u32"];
      assert.ok(typeof number === "number");
      return number;
    };
    assert.equal(word(valueAt(after, "MetaData.AllDataSaveOffset")), word(valueAt(before, "MetaData.AllDataSaveOffset")) + 40);
    assert.equal(word(valueAt(after, "MetaData.AllDataSaveSize")), word(valueAt(before, "MetaData.AllDataSaveSize")) + 40);
    assert.equal(word(valueAt(after, "MetaData.SaveDataOffsetPos.0")), word(valueAt(before, "MetaData.SaveDataOffsetPos.0")) + 24);
    assert.equal(word(valueAt(after, "MetaData.SaveDataSize.0")), word(valueAt(before, "MetaData.SaveDataSize.0")) + 24);
    assert.equal(word(valueAt(after, "MetaData.SaveDataSize.1")), word(valueAt(before, "MetaData.SaveDataSize.1")), "other files unchanged");
    assert.ok(result.report.some((line) => line.includes("(5 cases, 3 saved: +24 bytes in the save)")));
  });
}

if (!("skipReason" in configured)) {
  test("a banana copied from another map lives in the map it is put in, its name with that map's, by language", () => {
    const lagoonBanana: TaggedJson = {
      operation: "addBanana",
      map: "RaceLevelStage",
      fromMap: "LakeLevelStage",
      copyOf: "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb",
      idSeed: "lagoon-banana",
      moveTo: { X: 228, Y: -292, Z: 105 },
      floor: 1101,
      name: "A banana from the lagoon",
      names: { EUfr: "Une banane du lagon" },
    };
    const result = applyBnzonPatch(parseBnzon(patchText([declareFloor, lagoonBanana])), configured.romfs);
    const stored = result.files.get("BananamondInfoList.alsarc.zs");
    assert.ok(stored !== undefined);
    const lines = readByml(readSarc(decompressZstd(stored)).files.get("Race.ss__BananamondInfoList.bgyml") ?? new Uint8Array()).root;
    assert.ok(lines !== null);
    const list = encodeTaggedValue(lines);
    assert.ok(typeof list === "object" && list !== null && !Array.isArray(list) && Array.isArray(list["Bananamond"]));
    const last = list["Bananamond"][list["Bananamond"].length - 1];
    assert.ok(typeof last === "object" && last !== null && !Array.isArray(last));
    assert.equal(last["Stage"], "RaceLevelStage");
    assert.equal(last["Mstxt"], "Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond.mstxt");
    const label = last["Label"];
    assert.ok(typeof label === "string");
    for (const archive of [...result.files.keys()].filter((path) => path.startsWith("Mals/"))) {
      const file = readMsbt(readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array())).files.get("Glossary/LevelMsg/Develop/RaceLevelStage/Bananamond.msbt") ?? new Uint8Array());
      const index = msbtLabels(file).get(label);
      assert.ok(index !== undefined, archive);
      const said = String.fromCharCode(...(msbtMessages(file)[index] ?? []));
      assert.equal(said, archive.startsWith("Mals/EUfr.") ? "Une banane du lagon" : "A banana from the lagoon", archive);
    }
  });

  test("a copied checkpoint gets its name on the map it is put in, in every language; only a checkpoint can", () => {
    const checkpoint: Readonly<Record<string, TaggedJson>> = {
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
    const result = applyBnzonPatch(parseBnzon(patchText([checkpoint])), configured.romfs);
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const list = valueAt(map, "0.ObjectList");
    const copy = Array.isArray(list) ? list[list.length - 1] : null;
    assert.ok(typeof copy === "object" && copy !== null && !Array.isArray(copy));
    assert.equal(copy["UnitConfigName"], "CheckPoint");
    const label = `${String(copy["Id"])}_CheckPoint`;
    const archives = [...result.files.keys()].filter((path) => path.startsWith("Mals/"));
    assert.equal(archives.length, 17);
    for (const archive of archives) {
      const file = readMsbt(readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array())).files.get("Glossary/LevelMsg/Develop/RaceLevelStage/Location.msbt") ?? new Uint8Array());
      const index = msbtLabels(file).get(label);
      assert.ok(index !== undefined, archive);
      const said = String.fromCharCode(...(msbtMessages(file)[index] ?? []));
      assert.equal(said, archive.startsWith("Mals/EUfr.") ? "Le quai rouge" : "The Red Pier", archive);
    }
    const attributes = result.files.get("Event/MalsAttributesExporterParam/Glossary/LevelMsg/Develop/RaceLevelStage/Location.ss__MalsAttributesExporterParam.bgyml");
    assert.ok(attributes !== undefined);
    const labels = valueAt(readByml(attributes).root as Parameters<typeof valueAt>[0], "LabelList");
    assert.ok(typeof labels === "object" && labels !== null && !Array.isArray(labels) && label in labels);
    assert.throws(() => parseBnzon(patchText([{ ...checkpoint, checkpointName: { name: "Two\nlines" } }])), /checkpointName\.name must be printable/);
    const barrel = { ...checkpoint, fromMap: "WildLevelStage", objectId: "5b455800-65b7-4daf-882f-8ddd8bdc7143" };
    assert.throws(() => applyBnzonPatch(parseBnzon(patchText([barrel])), configured.romfs), /the copy is not a checkpoint/);
  });

  test("a sublayer's banana names no floor: the patcher gives it", () => {
    const sublayer = (operation: TaggedJson): string =>
      JSON.stringify({
        format: "bnzon",
        formatVersion: 1,
        recompVersion: "0.5.1+44ba6b1",
        game: "Donkey Kong Bananza",
        gameVersion: "3.2.0",
        tool: "test",
        name: "test",
        author: "test",
        idNamespace: "test/banana",
        kind: "sublayer",
        arrival: { position: { X: 0, Y: 0, Z: 0 }, direction: 0, radius: 15 },
        exit: { position: { X: 0, Y: -100, Z: 0 }, direction: 0, radius: 15 },
        operations: [operation],
      });
    const { map: _map, floor: _floor, ...rest } = banana as Record<string, TaggedJson>;
    assert.throws(() => parseBnzon(sublayer({ ...rest, floor: 1101 })), /the patcher gives it/);
    const parsed = parseBnzon(sublayer({ ...rest, fromMap: "LakeLevelStage" })).operations[0];
    assert.ok(parsed?.operation === "addBanana" && parsed.fromMap === "LakeLevelStage");
  });
}

if (!("skipReason" in configured)) {
  test("with saveData, a copied saved switch gets its one case in the save data list", () => {
    const switchCopy: TaggedJson = {
      operation: "copySwitch",
      map: "RaceLevelStage",
      fromMap: "RaceLevelStage",
      fromList: "ObjectList",
      objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
      link: "Links.SaveDestroyedOn.0",
      idSeed: "kept-switch",
      saveData: true,
    };
    const result = applyBnzonPatch(parseBnzon(patchText([switchCopy])), configured.romfs);
    const listPath = "GameData/GameDataList.Product.320.byml.zs";
    const before = readByml(configured.romfs.readFile(listPath)).root;
    const after = readByml(decompressZstd(result.files.get(listPath) ?? new Uint8Array())).root;
    assert.ok(before !== null && after !== null);
    const count = (root: typeof before, table: string): number => {
      const list = valueAt(root, `Data.${table}`);
      return Array.isArray(list) ? list.length : -1;
    };
    assert.equal(count(after, "Bool"), count(before, "Bool") + 1, "one case");
    assert.equal(count(after, "Struct"), count(before, "Struct"), "no new structure");
    assert.ok(result.report.some((line) => line.includes("(1 cases, 1 saved: +8 bytes in the save)")));
  });
}

if (!("skipReason" in configured)) {
  test("a saved switch can use a banana's 'in the collection' case: no new case, the same Bool", () => {
    const switchOnBanana: TaggedJson = {
      operation: "copySwitch",
      map: "RaceLevelStage",
      fromMap: "RaceLevelStage",
      fromList: "ObjectList",
      objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
      link: "Links.SaveDestroyedOn.0",
      idSeed: "collection-switch",
      savedAs: { bananaCollected: "banana" },
    };
    const withSave: TaggedJson = { ...(banana as object), saveData: true };
    const result = applyBnzonPatch(parseBnzon(patchText([switchOnBanana, declareFloor, withSave])), configured.romfs);
    const listPath = "GameData/GameDataList.Product.320.byml.zs";
    const before = readByml(configured.romfs.readFile(listPath)).root;
    const after = readByml(decompressZstd(result.files.get(listPath) ?? new Uint8Array())).root;
    assert.ok(before !== null && after !== null);
    const bools = (root: typeof before): number => {
      const list = valueAt(root, "Data.Bool");
      return Array.isArray(list) ? list.length : -1;
    };
    assert.equal(bools(after), bools(before) + 5, "only the banana's 5 cases, none for the switch");
    assert.ok(result.report.some((line) => line.includes('uses the "in the collection" case of the banana')));
    assert.throws(
      () => applyBnzonPatch(parseBnzon(patchText([switchOnBanana, declareFloor, banana])), configured.romfs),
      /has no save entries: give it "saveData": true first/,
    );
  });
}

if (!("skipReason" in configured)) {
  test("with saveKept, a saved switch's case is kept at a change of stratum: reset 1 as a banana's, the game's 33 without it", () => {
    const listPath = "GameData/GameDataList.Product.320.byml.zs";
    /** The ResetTypeValue of the Bool cases the patch adds, in the order of the list. */
    const addedResets = (saveKept: boolean): number[] => {
      const switchCopy: TaggedJson = {
        operation: "copySwitch",
        map: "RaceLevelStage",
        fromMap: "RaceLevelStage",
        fromList: "ObjectList",
        objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
        link: "Links.SaveDestroyedOn.0",
        idSeed: "kept-switch",
        saveData: true,
        ...(saveKept ? { saveKept: true } : {}),
      };
      const result = applyBnzonPatch(parseBnzon(patchText([switchCopy])), configured.romfs);
      const beforeRoot = readByml(configured.romfs.readFile(listPath)).root;
      const afterRoot = readByml(decompressZstd(result.files.get(listPath) ?? new Uint8Array())).root;
      assert.ok(beforeRoot !== null && afterRoot !== null);
      const before = valueAt(beforeRoot, "Data.Bool");
      const after = valueAt(afterRoot, "Data.Bool");
      assert.ok(Array.isArray(before) && Array.isArray(after));
      // Written as patch JSON: a number, or { "$u32": n }.
      return after.slice(before.length).map((entry) => {
        const value = entry !== null && typeof entry === "object" && !Array.isArray(entry) ? entry["ResetTypeValue"] : undefined;
        const number = value !== null && typeof value === "object" && !Array.isArray(value) ? Object.values(value)[0] : value;
        return typeof number === "number" ? number : -1;
      });
    };
    assert.deepEqual(addedResets(true), [1]);
    assert.deepEqual(addedResets(false), [33]);
  });

  test("saveKept needs saveData", () => {
    const lone: TaggedJson = { operation: "copySwitch", map: "RaceLevelStage", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: "x", link: "Links.SaveDestroyedOn.0", idSeed: "s", saveKept: true };
    assert.throws(() => parseBnzon(patchText([lone])), /"saveKept" keeps the switch's own save case: it needs "saveData": true/);
  });
}

if (!("skipReason" in configured)) {
  test("with saveData, a copied peg gets its own case, named by its Id as the game's pegs are", () => {
    const pegCopy: TaggedJson = {
      operation: "copyObject",
      fromMap: "RaceLevelStage",
      fromScenario: 3,
      fromList: "ObjectList",
      objectId: "27d5503a-516f-4673-9054-9654c6b82cc0",
      toMap: "RaceLevelStage",
      scenarios: [3],
      idSeed: "kept-peg",
      remove: ["Links.WriteClearMission", "Links.SaveDestroyedOn"],
      saveData: true,
    };
    const result = applyBnzonPatch(parseBnzon(patchText([pegCopy])), configured.romfs);
    const listPath = "GameData/GameDataList.Product.320.byml.zs";
    const before = readByml(configured.romfs.readFile(listPath)).root;
    const after = readByml(decompressZstd(result.files.get(listPath) ?? new Uint8Array())).root;
    assert.ok(before !== null && after !== null);
    // The pegs' structure (hash 0x8c596c1d): one member per peg of the game, named murmur3 of the peg's Id.
    const pegs = (root: BymlValue): number => {
      const data = isBymlHash(root) ? root.entries.get("Data") : undefined;
      const list = isBymlHash(data) ? data.entries.get("Struct") : undefined;
      const holder = isBymlArray(list)
        ? list.items.find((entry) => {
            const hash = isBymlHash(entry) ? entry.entries.get("Hash") : undefined;
            return hash !== undefined && typeof hash !== "string" && hash.kind === "scalar" && new DataView(hash.bytes.buffer, hash.bytes.byteOffset, 4).getUint32(0, true) === 0x8c596c1d;
          })
        : undefined;
      const members = isBymlHash(holder) ? holder.entries.get("DefaultValue") : undefined;
      return isBymlArray(members) ? members.items.length : -1;
    };
    assert.equal(pegs(before), 38);
    assert.equal(pegs(after), 39, "one more member in the pegs' structure");
    assert.ok(result.report.some((line) => line.includes("(1 cases, 1 saved: +8 bytes in the save)")));
  });
}

if (!("skipReason" in configured)) {
  test("a character of another map talks in the rhinodrome: one balloon, and the three of a two-balloon villager", () => {
    const romfs = configured.romfs;
    const ZEBRA = "ef862462-54ed-4d29-911e-20d2d943c3c8";
    const VILLAGER = "b855c4bc-f733-43e0-9557-e768a5849a71";
    const result = applyBnzonPatch(
      parseBnzon(
        patchText([
          { operation: "addTalkingNpc", map: "RaceLevelStage", fromMap: "BranchLevelStage", copyOf: ZEBRA, idSeed: "zebra", moveTo: { X: 0, Y: 0, Z: 0 }, line: "From Branch!" },
          {
            operation: "addTalkingNpc",
            map: "RaceLevelStage",
            fromMap: "BranchLevelStage",
            copyOf: VILLAGER,
            idSeed: "villager",
            moveTo: { X: 5, Y: 0, Z: 0 },
            line: "First",
            moreBalloons: [
              { key: "SwitchLow", line: "Low" },
              { key: "SwitchHigh", line: "High", lines: { EUfr: "Haut" } },
            ],
          },
        ]),
      ),
      romfs,
    );
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const list = valueAt(map, "0.ObjectList");
    assert.ok(Array.isArray(list));
    const units = list.slice(-2).map((object) => (typeof object === "object" && object !== null && !Array.isArray(object) ? object["UnitConfigName"] : null));
    assert.deepEqual(units, ["Npc2AnimalTalkerZebra", "Npc2VoxelTalkerRandom"]);
    const villagerId = (list.at(-1) as Record<string, unknown>)["Id"];
    // The lines are in the rhinodrome's own message file, in every language.
    const said = (language: string, label: string): string => {
      const archive = [...result.files.keys()].find((path) => path.startsWith(`Mals/${language}.Product`));
      assert.ok(archive !== undefined, language);
      const sarc = readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array()));
      for (const [name, data] of sarc.files) {
        if (name.startsWith("StageMsg/RaceLevelStage/") && name.endsWith(".msbt")) {
          const file = readMsbt(data);
          const index = msbtLabels(file).get(label);
          if (index !== undefined) {
            return String.fromCharCode(...(msbtMessages(file)[index] ?? []));
          }
        }
      }
      assert.fail(`${language}: "${label}" is in no message file of the rhinodrome`);
    };
    assert.equal(said("USen", `${String(villagerId)}_TalkBalloon`), "First");
    assert.equal(said("USen", `${String(villagerId)}_TalkBalloon_SwitchLow`), "Low");
    assert.equal(said("USen", `${String(villagerId)}_TalkBalloon_SwitchHigh`), "High");
    assert.equal(said("EUfr", `${String(villagerId)}_TalkBalloon_SwitchHigh`), "Haut");
  });
}

if (!("skipReason" in configured)) {
  test("a balloon NPC of the rhinodrome made a conversation: its line takes the settings of one of the map's conversations", () => {
    const result = applyBnzonPatch(
      parseBnzon(
        patchText([
          {
            operation: "addTalkingNpc",
            map: "RaceLevelStage",
            copyOf: MINER,
            idSeed: "npc-talks",
            moveTo: { X: 228, Y: -295, Z: 111 },
            talk: "message",
            line: "First page.\n\nSecond page.",
            afterSwitch: { talk: "message", line: "After." },
            set: { EventFileParamPath: "SimpleLookCameraTalk_LookCameraTalk" },
          },
        ]),
      ),
      configured.romfs,
    );
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const list = valueAt(map, "0.ObjectList");
    assert.ok(Array.isArray(list));
    const made = list.at(-1) as Record<string, unknown>;
    assert.equal(made["EventFileParamPath"], "SimpleLookCameraTalk_LookCameraTalk");
    const id = String(made["Id"]);
    const archive = [...result.files.keys()].find((path) => path.startsWith("Mals/USen.Product"));
    assert.ok(archive !== undefined);
    const sarc = readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array()));
    // In the simple NPCs' file, where its event file reads it (in NpcCrankyKong, the game said "LabelNotFound").
    const data = sarc.files.get("StageMsg/RaceLevelStage/SimpleNpcEvent.msbt");
    assert.ok(data !== undefined);
    const found = readMsbt(data);
    assert.ok(msbtLabels(found).has(`${id}_TalkMessage`), "the conversation is in the simple NPCs' message file");
    assert.ok(msbtLabels(found).has(`${id}_TalkMessage_SwitchOn`));
    const units = msbtMessages(found)[msbtLabels(found).get(`${id}_TalkMessage`) ?? -1] ?? new Uint16Array();
    assert.ok([...units].join(",").includes("14,0,4,0"), "its two pages, with the game's page code");
  });
}

if (!("skipReason" in configured)) {
  test("a conversation's third line goes to the first line's message file, in every language, with its settings", () => {
    const result = applyBnzonPatch(
      parseBnzon(
        patchText([
          {
            operation: "addTalkingNpc",
            map: "RaceLevelStage",
            copyOf: MINER,
            idSeed: "npc-third",
            moveTo: { X: 228, Y: -295, Z: 111 },
            talk: "message",
            line: "I have a banana for you.",
            afterSwitch: { talk: "message", line: "Here, it is yours!" },
            thirdLine: { line: "You already had your banana.", lines: { EUfr: "Tu as déjà eu ta banane." } },
            set: { EventFileParamPath: "SimpleLookCameraTalk_LookCameraTalk" },
          },
        ]),
      ),
      configured.romfs,
    );
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const list = valueAt(map, "0.ObjectList");
    assert.ok(Array.isArray(list));
    const id = String((list.at(-1) as Record<string, unknown>)["Id"]);
    const archives = [...result.files.keys()].filter((path) => path.startsWith("Mals/"));
    assert.equal(archives.length, 17, "one message archive per language");
    for (const archive of archives) {
      const data = readSarc(decompressZstd(result.files.get(archive) ?? new Uint8Array())).files.get("StageMsg/RaceLevelStage/SimpleNpcEvent.msbt");
      assert.ok(data !== undefined, archive);
      const file = readMsbt(data);
      const index = msbtLabels(file).get(`${id}_Third`);
      assert.ok(index !== undefined, `${archive}: the third line is in the first line's message file`);
      const expected = archive.startsWith("Mals/EUfr.") ? "Tu as déjà eu ta banane." : "You already had your banana.";
      assert.equal(String.fromCharCode(...(msbtMessages(file)[index] ?? [])), expected, archive);
    }
    const attributesPath = [...result.files.keys()].find((path) => path.startsWith("Event/MalsAttributesExporterParam/StageMsg/RaceLevelStage/SimpleNpcEvent."));
    assert.ok(attributesPath !== undefined);
    const stored = result.files.get(attributesPath) ?? new Uint8Array();
    const attributes = readByml(attributesPath.endsWith(".zs") ? decompressZstd(stored) : stored).root;
    assert.ok(attributes !== null);
    const labels = encodeTaggedValue(attributes) as Record<string, Record<string, unknown>>;
    const first = labels["LabelList"]?.[`${id}_TalkMessage`];
    assert.ok(first !== undefined);
    assert.deepEqual(labels["LabelList"]?.[`${id}_Third`], first, "the third line has the first line's settings");
    assert.ok(result.report.some((line) => line.includes("3 lines")), "the report counts the third line");
  });
}

if (!("skipReason" in configured)) {
  /** Every object of every scenario's object list, as tagged JSON. */
  const objectsOf = (result: ReturnType<typeof applyBnzonPatch>): Record<string, TaggedJson>[] => {
    const root = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(root !== null);
    const scenarios = encodeTaggedValue(root);
    assert.ok(Array.isArray(scenarios));
    return scenarios.flatMap((scenario) => {
      const list = typeof scenario === "object" && scenario !== null && !Array.isArray(scenario) ? scenario["ObjectList"] : undefined;
      return Array.isArray(list) ? (list as Record<string, TaggedJson>[]) : [];
    });
  };
  const cranky: TaggedJson = { operation: "copyObject", fromMap: "RaceLevelStage", fromList: "ObjectList", objectId: CRANKY, toMap: "RaceLevelStage", idSeed: "cranky", moveTo: { X: 228, Y: -295, Z: 118 } };
  const crankysBanana: TaggedJson = { ...(banana as object), idSeed: "banana-of-cranky", name: "Banane de Cranky", moveTo: { X: 228, Y: -292, Z: 121 } };
  const given = (operation: TaggedJson, giver: string): TaggedJson => ({ ...(operation as object), givenBy: giver });

  test("a banana given by a character is in its BananamondSub link, not in the map's list, and still registered", () => {
    const plain = objectsOf(applyBnzonPatch(parseBnzon(patchText([declareFloor, npc, cranky, banana, crankysBanana])), configured.romfs));
    const result = applyBnzonPatch(parseBnzon(patchText([declareFloor, npc, cranky, given(banana, "npc"), given(crankysBanana, "cranky")])), configured.romfs);
    const objects = objectsOf(result);
    const byComment = (list: Record<string, TaggedJson>[], comment: string): Record<string, TaggedJson>[] => list.filter((object) => object["comment"] === comment);
    const plainBanana = byComment(plain, 'MOD: banana "Banane dangereuse"')[0];
    const plainCrankysBanana = byComment(plain, 'MOD: banana "Banane de Cranky"')[0];
    assert.ok(plainBanana !== undefined && plainCrankysBanana !== undefined, "without givenBy, the bananas are in the map's list");
    assert.equal(byComment(objects, 'MOD: banana "Banane dangereuse"').length, 0, "given, the banana is not in the map's list");
    assert.equal(byComment(objects, 'MOD: banana "Banane de Cranky"').length, 0);

    // The game's own banana link (Cranky's), to compare with.
    const gameRoot = readByml(readSarc(configured.romfs.readFile("StageData/RaceLevelStage.alsarc.zs")).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(gameRoot !== null);
    const gameCranky = (encodeTaggedValue(gameRoot) as Record<string, TaggedJson>[]).flatMap((scenario) => scenario["ObjectList"] as Record<string, TaggedJson>[]).find((object) => object["Id"] === CRANKY);
    const gameLink = ((gameCranky?.["Links"] as Record<string, TaggedJson> | undefined)?.["BananamondSub"] as Record<string, TaggedJson>[] | undefined)?.[0];
    assert.ok(gameLink !== undefined);

    // A character that holds no banana: the banana, with its own links, linked as the game's banana givers hold theirs.
    const npcs = objects.filter((object) => object["UnitConfigName"] === "Npc2AnimalTalkerMonkeyMiner" && String(object["comment"]).startsWith("MOD:"));
    assert.ok(npcs.length > 0);
    for (const holder of npcs) {
      const held = (holder["Links"] as Record<string, TaggedJson>)["BananamondSub"];
      assert.ok(Array.isArray(held) && held.length === 1, "one banana in the link");
      const entry = held[0] as Record<string, TaggedJson>;
      assert.deepEqual({ ...entry, LinkType: null, LinkLabel: null }, { ...plainBanana, LinkType: null, LinkLabel: null }, "the banana as it was in the list");
      assert.equal(entry["LinkType"], "Normal");
      assert.ok(entry["LinkLabel"] === gameLink["LinkLabel"], "the link label is the game's");
    }

    // A copy of the game's Cranky: his banana replaced, how it was linked and its links (its switch) kept.
    const plainCranky = plain.find((object) => object["UnitConfigName"] === "Npc2KongTalkerCrankyKong" && object["Id"] !== CRANKY);
    const crankys = objects.filter((object) => object["UnitConfigName"] === "Npc2KongTalkerCrankyKong" && object["Id"] !== CRANKY);
    assert.ok(plainCranky !== undefined && crankys.length > 0);
    const plainLinks = plainCranky["Links"] as Record<string, TaggedJson>;
    const plainHeld = (plainLinks["BananamondSub"] as Record<string, TaggedJson>[])[0];
    assert.ok(plainHeld !== undefined);
    for (const holder of crankys) {
      const links = holder["Links"] as Record<string, TaggedJson>;
      assert.deepEqual(links["BananamondSub"], [{ ...plainCrankysBanana, LinkType: plainHeld["LinkType"], LinkLabel: plainHeld["LinkLabel"], Links: plainHeld["Links"] }]);
      assert.deepEqual({ ...links, BananamondSub: null }, { ...plainLinks, BananamondSub: null }, "his other links are kept");
      // One switch, as the game's Crankys: the one his banana turns on is the one his dialogue reads.
      const turnedOn = (((links["BananamondSub"] as Record<string, TaggedJson>[])[0]?.["Links"] as Record<string, TaggedJson>)["SwitchDeadOn"] as Record<string, TaggedJson>[])[0];
      const readByDialogue = (links["SwitchEventChange"] as Record<string, TaggedJson>[])[0];
      assert.ok(turnedOn !== undefined && readByDialogue !== undefined);
      assert.deepEqual([readByDialogue["Id"], readByDialogue["Guid"]], [turnedOn["Id"], turnedOn["Guid"]]);
      assert.notEqual(turnedOn["Id"], "0f9b06c6-9a71-45dc-8418-e970269a2ab4", "a switch of its own, not the game Cranky's");
    }

    // Still registered: a line in the banana list for each, and the report says who gives it.
    const list = readByml(readSarc(decompressZstd(result.files.get("BananamondInfoList.alsarc.zs") ?? new Uint8Array())).files.get("Race.ss__BananamondInfoList.bgyml") ?? new Uint8Array()).root;
    assert.ok(list !== null);
    const objectIds = JSON.stringify(encodeTaggedValue(list));
    assert.ok(objectIds.includes(String(plainBanana["Id"])) && objectIds.includes(String(plainCrankysBanana["Id"])), "both bananas have their line");
    assert.equal(result.report.filter((line) => line.includes("given by the character")).length, 2);
  });

  test("a banana giver: the actor of the mod, its dialogue, parameter file, actor pack, rooms and preload lines", () => {
    const romfs = configured.romfs;
    const second: TaggedJson = { ...(bananaGiver as object), idSeed: "giver-2", moveTo: { X: 232, Y: -295, Z: 111 } };
    const giverBanana: TaggedJson = { ...(banana as object), givenBy: "giver" };
    const secondBanana: TaggedJson = { ...(banana as object), idSeed: "banana-2", name: "Seconde banane", givenBy: "giver-2" };
    const result = applyBnzonPatch(parseBnzon(patchText([declareFloor, bananaGiver, second, giverBanana, secondBanana])), romfs);
    const uncompressed = (path: string): Uint8Array => {
      const stored = result.files.get(path);
      assert.ok(stored !== undefined, path);
      return path.endsWith(".zs") ? decompressZstd(stored) : stored;
    };
    // The names: one dialogue, one parameter file and one actor (one game character copied) for the whole patch.
    const dialogues = [...result.files.keys()].filter((path) => path.startsWith("Event/EventFlow/"));
    const packs = [...result.files.keys()].filter((path) => path.startsWith("Pack/Actor/"));
    const parameterFiles = [...result.files.keys()].filter((path) => path.startsWith("Event/EvfcParam/"));
    assert.equal(dialogues.length, 1);
    assert.equal(packs.length, 1);
    assert.equal(parameterFiles.length, 1);
    const mark = /^Event\/EventFlow\/KongradeGiveBanana([0-9a-f]{8})\.bfevfl\.zs$/.exec(dialogues[0] ?? "")?.[1];
    assert.ok(mark !== undefined, "the dialogue's name carries the patch's mark");
    const dialogue = `KongradeGiveBanana${mark}`;
    const parameterFile = `KongradeBananaGiver${mark}`;
    const actor = `Npc2AnimalTalkerMonkeyMinerKg${mark}`;
    assert.deepEqual(packs, [actorPackGamePath(actor)]);
    assert.deepEqual(parameterFiles, [parameterFileGamePath(parameterFile)]);

    // The files are the recipes' own, made from the user's game.
    assert.deepEqual(uncompressed(dialogues[0] ?? ""), makeBananaDialogueFile(romfs, dialogue));
    const parameterBytes = makeBananaParameterFile(readBananaParameterModel(romfs), dialogue);
    assert.deepEqual(uncompressed(parameterFileGamePath(parameterFile)), parameterBytes);
    const actorFiles = makeNpcActorFiles(romfs, {
      gameActor: "Npc2AnimalTalkerMonkeyMiner",
      actorName: actor,
      parameterFile: { name: parameterFile, data: parameterBytes, model: BANANA_PARAMETER_MODEL },
      withoutSubActors: [],
    });
    assert.deepEqual(uncompressed(actorPackGamePath(actor)), actorFiles.files.get(actorPackGamePath(actor)));

    // Each giver: the actor of the mod, the class of the game's miner, the parameter file, its banana.
    const objects = objectsOf(result);
    const givers = objects.filter((object) => object["UnitConfigName"] === actor);
    assert.equal(givers.length, 2 * 3, "two givers in the three scenarios");
    for (const giver of givers) {
      assert.equal(giver["ObjectName"], actor);
      assert.equal(giver["ParameterClassName"], "Npc2AnimalTalkerMonkeyMiner", "the class stays the game character's");
      assert.equal(giver["EventFileParamPath"], parameterFile);
      const held = (giver["Links"] as Record<string, TaggedJson>)["BananamondSub"];
      assert.ok(Array.isArray(held) && held.length === 1);
    }

    // Rooms in the size table, and the preload lines in each scenario.
    const table = readResourceSizeTable(uncompressed("System/Resource/ResourceSizeTable.Product.rsizetable.zs"));
    for (const key of [
      `Event/EventFlow/${dialogue}.bfevfl`,
      `Pack/Actor/${actor}.pack`,
      `Actor/${actor}.al__Actor__ActorParam.bgyml`,
      `Component/EventFlow/${actor}.al__Actor__EventFlowParam.bgyml`,
      parameterFileGamePath(parameterFile),
    ]) {
      assert.ok((roomOf(table, key) ?? 0) > 0, `${key} has its room`);
    }
    for (const scenario of [1, 2, 3]) {
      const preload = encodeTaggedValue(readByml(uncompressed(`SystemData/PreLoadList/RaceLevelStage_${scenario}.byml.zs`)).root ?? { kind: "array", items: [] });
      assert.ok(Array.isArray(preload));
      for (const line of [`Event/EventFlow/${dialogue}.dev.bfevfl`, parameterFileGamePath(parameterFile), `Pack/Actor/${actor}.pack`]) {
        assert.equal(preload.filter((item) => item === line).length, 1, `scenario ${scenario}: ${line} once`);
      }
    }
  });

  test("two mods with banana givers install together: each its own files, named from its idNamespace", () => {
    const giverMod = (name: string, floor: number): { name: string; patch: ReturnType<typeof parseBnzon>; assets: Map<string, Uint8Array> } => ({
      name,
      patch: parseBnzon(
        patchText(
          [
            // Copied from the game's own floor entry: the first mod adds another.
            { ...(declareFloor as object), copyWhere: { InfoType: "Floor", FloorNum: { $i32: 1100 } }, set: { FloorNum: { $i32: floor } } },
            bananaGiver,
            { ...(banana as object), floor, givenBy: "giver" },
          ],
          `test/${name}`,
        ),
      ),
      assets: new Map(),
    });
    const result = applyBnzonPatches([giverMod("first", 1101), giverMod("second", 1102)], configured.romfs);
    const packs = [...result.files.keys()].filter((path) => path.startsWith("Pack/Actor/Npc2AnimalTalkerMonkeyMinerKg"));
    const dialogues = [...result.files.keys()].filter((path) => path.startsWith("Event/EventFlow/KongradeGiveBanana"));
    assert.equal(packs.length, 2);
    assert.equal(dialogues.length, 2);
  });

  test("a banana giver needs its banana; the building-site Grumpy cannot be one, the Grumpy that talks can", () => {
    assert.throws(
      () => applyBnzonPatch(parseBnzon(patchText([declareFloor, bananaGiver])), configured.romfs),
      /the character "giver" gives a banana, but no banana of the patch is given by it/,
    );
    const building: TaggedJson = { ...(bananaGiver as object), fromMap: "SoundLevelStage", copyOf: "9c3e9768-c8f9-4a63-a2f5-73a8fddfd607" };
    assert.throws(() => applyBnzonPatch(parseBnzon(patchText([declareFloor, building, { ...(banana as object), givenBy: "giver" }])), configured.romfs), /plays its own dialogue/);
    const talking: TaggedJson = { ...(bananaGiver as object), fromMap: "RushVersusStage", copyOf: "b6642439-9ab9-4c54-8d9b-a55da65b5e85" };
    const made = applyBnzonPatch(parseBnzon(patchText([declareFloor, talking, { ...(banana as object), givenBy: "giver" }])), configured.romfs);
    assert.ok([...made.files.keys()].some((path) => /^Pack\/Actor\/Npc2KongTalkerBossKongKg[0-9a-f]{8}\.pack/.test(path)));
  });

  test("a banana is given only by a character added earlier, in the same scenarios", () => {
    assert.throws(
      () => applyBnzonPatch(parseBnzon(patchText([declareFloor, npc, given(banana, "nobody")])), configured.romfs),
      /no earlier operation of this patch added a character with the seed "nobody"/,
    );
    assert.throws(
      () => applyBnzonPatch(parseBnzon(patchText([declareFloor, { ...(npc as object), scenarios: [1] }, { ...(given(banana, "npc") as object), scenarios: [2] }])), configured.romfs),
      /must be in the same scenarios/,
    );
  });

  test("the plain Void without its flying pod: an actor of the mod in its placement, its rooms and its preload line", () => {
    const romfs = configured.romfs;
    const VOID = "1f2b78ad-1a58-4a8f-b3ff-545882ef586a";
    const standing: TaggedJson = {
      operation: "addTalkingNpc",
      map: "RaceLevelStage",
      fromMap: "IslandLevelStage",
      copyOf: VOID,
      idSeed: "void",
      moveTo: { X: 228, Y: -295, Z: 111 },
      line: "Standing!",
      remove: ["Links"],
      withoutSubActors: ["Npc2KongTalkerVoidPod"],
    };
    const result = applyBnzonPatch(parseBnzon(patchText([standing])), romfs);
    const uncompressed = (path: string): Uint8Array => {
      const stored = result.files.get(path);
      assert.ok(stored !== undefined, path);
      return path.endsWith(".zs") ? decompressZstd(stored) : stored;
    };
    const packs = [...result.files.keys()].filter((path) => path.startsWith("Pack/Actor/"));
    assert.equal(packs.length, 1);
    const actor = /^Pack\/Actor\/(Npc2KongTalkerVoidKg[0-9a-f]{8})\.pack\.zs$/.exec(packs[0] ?? "")?.[1];
    assert.ok(actor !== undefined, "the actor is named from the game's Void and the patch's mark");
    // No banana giver's files: its dialogue stays the game Void's.
    assert.deepEqual([...result.files.keys()].filter((path) => /^Event\/(EventFlow|EvfcParam)\//.test(path)), []);
    const made = makeNpcActorFiles(romfs, { gameActor: "Npc2KongTalkerVoid", actorName: actor, parameterFile: null, withoutSubActors: ["Npc2KongTalkerVoidPod"] });
    assert.deepEqual(uncompressed(actorPackGamePath(actor)), made.files.get(actorPackGamePath(actor)));

    const copies = objectsOf(result).filter((object) => object["UnitConfigName"] === actor);
    assert.equal(copies.length, 3, "in the three scenarios");
    for (const copy of copies) {
      assert.equal(copy["ObjectName"], actor);
      assert.equal(copy["ParameterClassName"], "Npc2KongTalkerVoid", "the class stays the game Void's");
      assert.equal(copy["EventFileParamPath"], "VoidKongIslandLevel2", "its event file stays the game Void's");
    }
    const table = readResourceSizeTable(uncompressed("System/Resource/ResourceSizeTable.Product.rsizetable.zs"));
    for (const key of [`Pack/Actor/${actor}.pack`, `Actor/${actor}.al__Actor__ActorParam.bgyml`, `Component/SubActor/${actor}.al__Actor__SubActorParam.bgyml`]) {
      assert.ok((roomOf(table, key) ?? 0) > 0, `${key} has its room`);
    }
    for (const scenario of [1, 2, 3]) {
      const preload = encodeTaggedValue(readByml(uncompressed(`SystemData/PreLoadList/RaceLevelStage_${scenario}.byml.zs`)).root ?? { kind: "array", items: [] });
      assert.ok(Array.isArray(preload));
      assert.equal(preload.filter((item) => item === `Pack/Actor/${actor}.pack`).length, 1, `scenario ${scenario}: the actor's pack once`);
    }
    assert.ok(result.report.some((line) => line.includes(`actor ${actor}, without Npc2KongTalkerVoidPod`)));
  });

  test("a silhouette held by the joint of the body: a voxel actor held as the game's clubs are, made around that joint", () => {
    const romfs = configured.romfs;
    const assets = new Map([["box.stl", writeStl(boxTriangles([-2.5, 1, 0.5], [2.5, 5, 1.5]))]]);
    const operation: TaggedJson = {
      operation: "addTalkingNpc",
      map: "RaceLevelStage",
      fromMap: "ArenaLevelStage",
      copyOf: "53f98f24-2784-4358-b05b-2c63b76f240e",
      idSeed: "held",
      moveTo: { X: 228, Y: -295, Z: 111 },
      line: "I am held.",
      silhouette: { models: ["box.stl"], follow: "joint" },
      set: { Rotate: { X: { $f32: 0 }, Y: { $f32: 90 }, Z: { $f32: 0 } } },
    };
    const result = applyBnzonPatch(parseBnzon(patchText([operation])), romfs, null, assets);
    const uncompressed = (path: string): Uint8Array => {
      const stored = result.files.get(path);
      assert.ok(stored !== undefined, path);
      return path.endsWith(".zs") ? decompressZstd(stored) : stored;
    };
    const setting = (data: Uint8Array | undefined): Record<string, TaggedJson> => {
      const root = data === undefined ? null : readByml(data).root;
      assert.ok(root !== null && isBymlHash(root));
      return encodeTaggedValue(root) as Record<string, TaggedJson>;
    };
    const [placed] = objectsOf(result).filter((object) => object["EventFileParamPath"] === "SimpleBalloon_Balloon").slice(-1);
    const actor = String(placed?.["UnitConfigName"]);
    assert.match(actor, /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    // The carrier, the eyes, the legs and the body: no anchor.
    const packs = [...result.files.keys()].filter((path) => path.startsWith("Pack/Actor/")).sort();
    assert.deepEqual(packs, [actor, `${actor}Body`, `${actor}EyeCenter`, `${actor}LegCenter`].map((name) => actorPackGamePath(name)).sort());
    const componentsIn = (name: string): { components: Record<string, TaggedJson>; memberOf: (component: string) => Uint8Array | undefined } => {
      const files = readSarc(uncompressed(actorPackGamePath(name))).files;
      const components = setting(files.get(`Actor/${name}.al__Actor__ActorParam.bgyml`))["Components"] as Record<string, TaggedJson>;
      return { components, memberOf: (component) => files.get(String(components[component]).replace("Work/", "").replace(".gyml", ".bgyml")) };
    };
    const carrier = componentsIn(actor);
    assert.equal(carrier.components["NpcVoxelParam"], undefined);
    assert.equal(carrier.components["VoxelParts"], undefined);
    const made = setting(carrier.memberOf("SubActor"))["CreatorList"] as Record<string, TaggedJson>[];
    assert.deepEqual(made.map((item) => [item["ArchiveName"], item["ClassName"]]), [[`${actor}EyeCenter`, "VoxelNpcEyes"], [`${actor}LegCenter`, "VoxelNpcLegs"], [`${actor}Body`, "VoxelPartsModel"]]);
    assert.deepEqual(made[2]?.["FixInfo"], { JointName: "Spine_Default" });
    // The body: the cutscene club's actor, with the NPC's model (no surface) and look, its part held by the model's root.
    const held = componentsIn(`${actor}Body`);
    assert.equal(setting(held.memberOf("Model"))["ModelArcName"], "VoxelNPC");
    assert.deepEqual(setting(held.memberOf("PhysicsParam")), { IsUseCollider: { $bool: true } });
    const parts = setting(held.memberOf("VoxelParts"))["VoxelPartsMap"] as Record<string, Record<string, TaggedJson>>;
    const body = Object.values(parts)[0] ?? {};
    assert.equal(Object.keys(parts).length, 1);
    assert.deepEqual(body["FixInfo"], { JointName: "Root" });
    assert.equal(body["InitShapeType"], "VgeoData");
    assert.equal(body["MaterialParameterName"], undefined);
    assert.equal(body["MaterialResource"], "Work/ActorData/Model/Npc/VoxelNPCNormal/output/VoxelNPCNormal.fmdb");
    const geometry = /Geometry\/(KongradeSilhouette[0-9a-f]{8})\./.exec(String(body["Geometry"]))?.[1] ?? "";
    // Around the joint at rest (2.886 m up, 8 cm behind the feet), not turned with the character (it turns at 90°).
    const geometryPath = [...result.files.keys()].find((path) => path.startsWith(`Voxel/Geometry/${geometry}.`) && path.includes(".alsarc"));
    assert.ok(geometryPath !== undefined && geometry !== "");
    const description = setting(readSarc(uncompressed(geometryPath)).files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`));
    const corner = (key: string): number[] => ["X", "Y", "Z"].map((axis) => Number(((description[key] as Record<string, TaggedJson>)[axis] as { $f32: number }).$f32));
    const centre = corner("AABBMin").map((low, axis) => (low + (corner("AABBMax")[axis] ?? 0)) / 2);
    const expected = [0, 3 - 2.886, 1 + 0.082];
    centre.forEach((value, axis) => assert.ok(Math.abs(value - (expected[axis] ?? 0)) < 0.5, `centre ${centre.join(", ")}`));
  });

  test("a copy of a voxel NPC with a silhouette of the mod: a character of its own actors, the game's NPCs untouched", () => {
    const romfs = configured.romfs;
    const copy = (idSeed: string, silhouette: TaggedJson | null, more: object = {}): TaggedJson => ({
      operation: "addTalkingNpc",
      map: "RaceLevelStage",
      fromMap: "ArenaLevelStage",
      copyOf: "53f98f24-2784-4358-b05b-2c63b76f240e",
      idSeed,
      moveTo: { X: 228, Y: -295, Z: 111 },
      line: `I am ${idSeed}.`,
      ...(silhouette === null ? {} : { silhouette }),
      ...more,
    });
    const facing = (degrees: number): object => ({ set: { Rotate: { X: { $f32: 0 }, Y: { $f32: degrees }, Z: { $f32: 0 } } } });
    // From the feet: 5 m wide, 1 to 5 m up, 1 m deep, its front 1.5 m before the feet.
    const assets = new Map([["box.stl", writeStl(boxTriangles([-2.5, 1, 0.5], [2.5, 5, 1.5]))]]);
    const box: TaggedJson = { models: ["box.stl"] };
    const apply = (operations: TaggedJson[]): ReturnType<typeof applyBnzonPatch> => applyBnzonPatch(parseBnzon(patchText(operations)), romfs, null, assets);
    const result = apply([copy("front", box, facing(0)), copy("again", box, facing(0)), copy("side", { models: ["box.stl"], materialId: 9, materials: { "box.stl": "VoxelNPC012" }, eyesAt: [0, 2.5, 1.6] }, facing(90)), copy("plain", null)]);
    const uncompressed = (path: string): Uint8Array => {
      const stored = result.files.get(path);
      assert.ok(stored !== undefined, path);
      return path.endsWith(".zs") ? decompressZstd(stored) : stored;
    };
    // The side copy's colour, added at the end of its scenes' material tables (the game's names keep their numbers).
    const tables = [...result.files.keys()].filter((path) => /^Voxel\/Const\/[^/]+\/MaterialTable\.bin$/.test(path));
    assert.ok(tables.length > 0, "a material table is extended");
    for (const path of tables) {
      const names = (data: Uint8Array): string[] => Array.from({ length: new DataView(data.buffer, data.byteOffset).getUint16(2, true) }, (_, index) => new TextDecoder().decode(data.subarray(4 + index * 40, 4 + (index + 1) * 40)).replace(/\0.*$/s, ""));
      const [game, ours] = [names(romfs.readFile(path)), names(uncompressed(path))];
      assert.deepEqual(ours, game.includes("VoxelNPC012") ? game : [...game, "VoxelNPC012"], path);
    }
    const setting = (data: Uint8Array | undefined): Record<string, TaggedJson> => {
      const root = data === undefined ? null : readByml(data).root;
      assert.ok(root !== null && isBymlHash(root));
      return encodeTaggedValue(root) as Record<string, TaggedJson>;
    };
    // The four copies, in the order of the patch (the map's list ends with them).
    const placed = objectsOf(result).filter((object) => /^Npc2VoxelTalkerDefault(Kg|$)/.test(String(object["UnitConfigName"])) && object["EventFileParamPath"] === "SimpleBalloon_Balloon").slice(-4);
    const [front, again, side, plain] = placed.map((object) => String(object["UnitConfigName"]));
    assert.match(front ?? "", /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    assert.equal(again, front, "the same silhouette, turned the same way: one actor");
    assert.match(side ?? "", /^Npc2VoxelTalkerDefaultKg[0-9a-f]{8}$/);
    assert.notEqual(side, front, "turned another way: a shape of its own");
    assert.equal(plain, "Npc2VoxelTalkerDefault", "without a silhouette: the game's actor");
    // The class of a talking character without a voxel body; the game's for the plain copy.
    assert.deepEqual(placed.map((object) => object["ParameterClassName"]), ["Npc2Banaroot", "Npc2Banaroot", "Npc2Banaroot", "Npc2VoxelTalkerDefault"]);
    // The game makes the object from this one: with the voxel NPCs' class, it crashes for want of a body (seen in game).
    assert.deepEqual(placed.map((object) => (object["UnitConfig"] as Record<string, TaggedJson>)["ParameterConfigName"]), placed.map((object) => object["ParameterClassName"]));

    // For each: five actors, a geometry (two files) and two models. No file of the game among the patch's.
    const own = [...result.files.keys()].filter((path) => /^(Pack\/Actor|Voxel\/Geometry|ObjectData|Model|Phive)\//.test(path)).sort();
    assert.equal(own.length, 2 * 9);
    assert.ok(own.every((path) => !romfs.has(path)));
    const table = readResourceSizeTable(uncompressed("System/Resource/ResourceSizeTable.Product.rsizetable.zs"));
    const boxes: number[][] = [];
    for (const actor of [front ?? "", side ?? ""]) {
      const packOf = (name: string): ReadonlyMap<string, Uint8Array> => readSarc(uncompressed(actorPackGamePath(name))).files;
      const componentsOf = (name: string): Record<string, TaggedJson> => setting(packOf(name).get(`Actor/${name}.al__Actor__ActorParam.bgyml`))["Components"] as Record<string, TaggedJson>;
      /** The setting an actor names for a component, read in its own pack. */
      const componentOf = (name: string, component: string): Record<string, TaggedJson> =>
        setting(packOf(name).get(String(componentsOf(name)[component]).replace("Work/", "").replace(".gyml", ".bgyml")));
      const madeBy = (name: string): Record<string, TaggedJson>[] => componentOf(name, "SubActor")["CreatorList"] as Record<string, TaggedJson>[];
      const [anchor, body, eyes, legs] = [`${actor}Anchor`, `${actor}Body`, `${actor}EyeCenter`, `${actor}LegCenter`];

      // The carrier: the game NPC without its voxel body, its eyes, its legs as they are, and the anchor.
      const game = romfs.readFile(actorPackGamePath("Npc2VoxelTalkerDefault"));
      for (const [member, data] of readSarc(game).files) {
        assert.deepEqual(packOf(actor).get(member), data, `${member} as the game has it`);
      }
      const gameComponents = setting(readSarc(game).files.get("Actor/Npc2VoxelTalkerDefault.al__Actor__ActorParam.bgyml"))["Components"] as Record<string, TaggedJson>;
      assert.deepEqual(Object.keys(gameComponents).filter((key) => !(key in componentsOf(actor))).sort(), ["ModelClusterUser", "NpcVoxelParam", "VoxelParts"]);
      assert.deepEqual(Object.keys(componentsOf(actor)).filter((key) => componentsOf(actor)[key] !== gameComponents[key]).sort(), ["AS", "Clipping", "PhysicsParam", "SubActor"]);
      // Its own animation graph, the game's playing the "Small" animations, which lean the least.
      assert.equal(componentsOf(actor)["AS"], `Work/AS/Root/${actor}.root.as`);
      const gameGraph = readAsb(romfs.readFile("AS/VoxelNpc.root.asb.zs"));
      const graph = readAsb(uncompressed(`AS/${actor}.root.asb.zs`));
      assert.deepEqual(graph.commands, gameGraph.commands);
      assert.ok(gameGraph.animationsOf("Wait").includes("Wait") && !graph.animationsOf("Wait").includes("Wait") && graph.animationsOf("Wait").includes("WaitSmall"));
      assert.ok(!romfs.has(`AS/${actor}.root.asb.zs`));
      assert.deepEqual(uncompressed(`AnimationEvent/AsNode/${actor}.root.baev.zs`), romfs.readFile("AnimationEvent/AsNode/VoxelNpc.root.baev.zs"));
      // The eyes and the anchor by the eyes' joint (seen in game); the side copy's eyes 2.5 m up and 1.6 m in front.
      const made = madeBy(actor);
      assert.deepEqual(made.map((one) => [one["ArchiveName"], one["ClassName"], (one["FixInfo"] as Record<string, TaggedJson> | undefined)?.["JointName"]]), [
        [eyes, "VoxelNpcEyes", "EyeCenter"],
        [legs, "VoxelNpcLegs", undefined],
        [anchor, "PartsModel", "EyeCenter"],
      ]);
      const moved = ((made[0]?.["FixInfo"] as Record<string, TaggedJson>)["LocalTrans"] ?? null) as Record<string, { $f32: number }> | null;
      if (actor === side) {
        assert.ok(moved !== null && Math.abs((moved["Y"]?.$f32 ?? 0) - (2.5 - 3.706)) < 0.01 && Math.abs((moved["Z"]?.$f32 ?? 0) - (1.6 - 1.04)) < 0.01, JSON.stringify(moved));
      } else {
        assert.equal(moved, null, "the eyes where the game has them");
      }
      assert.deepEqual(made[2]?.["FixInfo"], made[0]?.["FixInfo"], "the anchor where the eyes are: the body is made around it");
      assert.ok(!("SubActor" in componentsOf(body)), "the body makes nothing");
      const physics = componentOf(actor, "PhysicsParam");
      const collision = String(physics["ControllerSetPath"]).replace("Work/", "").replace(".gyml", ".bgyml");
      assert.deepEqual(physics["IsUseCollider"], { $bool: true });
      assert.ok(collision.includes("SmallBug") && romfs.has(collision), "a small collision of the game");
      assert.equal(componentOf(actor, "Clipping")["IsForceDynamicOccluder"], undefined);

      // The eyes and legs: the game's, under the mod's names, their skin with the first colour's textures, or the body's
      // (else white; the body's light blue with a colour of the mod).
      const colour = actor === side ? "VoxelNPC012" : "VoxelNPC000";
      for (const [name, game] of [[eyes, "VoxelNPCEyeCenter"], [legs, "VoxelNPCLegCenter"]] as const) {
        assert.equal(componentOf(name, "Model")["ModelArcName"], name);
        const model = readBfres(uncompressed(`Model/${name}.${name}.bfres.zs`)).models;
        const gameModel = readBfres(romfs.readFile(`Model/${game}.${game}.bfres.zs`)).models;
        assert.deepEqual(model.map((one) => one.name), [name]);
        assert.deepEqual(model[0]?.skeleton, gameModel[0]?.skeleton);
        const skin = model[0]?.materials.find((material) => material.name === "Mt_Replace");
        const samplers = skin?.samplerNames ?? [];
        assert.equal(skin?.textureNames[samplers.indexOf("_va0")], `${colour}_Alb`);
        // The NPCs' colours share their normals.
        assert.equal(skin?.textureNames[samplers.indexOf("_vn0")], "VoxelNPC000_Pnrm");
        assert.deepEqual(skin?.renderInfo.get("use_replace_texture"), ["0"]);
        assert.deepEqual(skin?.renderInfo.get("use_auto_replace_texture"), ["0"]);
        // The body's colours (else too light).
        const bodyColour = readShaderParams(romfs.readFile("Model/VoxelNPCNormal.VoxelNPCNormal.bfres.zs"), "Mt_VoxelNPC000").get("const_color0")?.value;
        assert.deepEqual(readShaderParams(uncompressed(`Model/${name}.${name}.bfres.zs`), "Mt_Replace").get("const_color0")?.value, bodyColour);
        assert.ok((roomOf(table, `Model/${name}.${name}.bfres`) ?? 0) >= uncompressed(`Model/${name}.${name}.bfres.zs`).length);
      }

      // The number of the skin: the game's 0, or the one asked for.
      const materialIdOf = (name: string): number => {
        const value = readShaderParams(uncompressed(`Model/${name}.${name}.bfres.zs`), "Mt_Replace").get("material_id")?.value;
        assert.ok(value !== undefined && value.length === 4);
        return new DataView(value.buffer, value.byteOffset, 4).getInt32(0, true);
      };
      assert.deepEqual([materialIdOf(eyes), materialIdOf(legs)], actor === side ? [9, 9] : [0, 0]);

      // The anchor: no surface, no animation of its own; it makes the body.
      assert.equal(componentOf(anchor, "Model")["ModelArcName"], "VoxelNPC");
      assert.ok(!("AnimInfo" in componentsOf(anchor)) && !("AS" in componentsOf(anchor)));
      assert.deepEqual(madeBy(anchor).map((one) => [one["ArchiveName"], one["ClassName"], one["FixInfo"]]), [[body, "VoxelRegenerateObj", undefined]]);

      // The body: the author's geometry, with the look of the game NPC's.
      const parts = componentOf(body, "VoxelParts")["VoxelPartsMap"] as Record<string, Record<string, TaggedJson>>;
      assert.deepEqual(Object.keys(parts), ["Default"]);
      const part = parts["Default"] ?? {};
      assert.deepEqual(part["IsRegisterRestoreData"], { $bool: true }, "it comes back");
      // Drawn as the maps' voxels (seen in game): the NPCs' way showed bare crystal without the colours.
      assert.equal(part["DisplayType"], undefined);
      assert.equal(part["MaterialResource"], undefined);
      assert.equal(part["Type"], "Work/Voxel/VoxelPartsType/MapObjDefault.al__Actor__VoxelPartsTypeParam.gyml");
      assert.deepEqual([...packOf(body).keys()].filter((member) => member.startsWith("Component/VoxelParts/")), [`Component/VoxelParts/${body}.al__Actor__VoxelPartsParam.bgyml`], "without the rocket's own voxel part");
      const geometry = /^Work\/Voxel\/Geometry\/(KongradeSilhouette[0-9a-f]{8})\.al__gen__VoxelGeometry\.gyml$/.exec(String(part["Geometry"]))?.[1] ?? "";
      const description = setting(readSarc(uncompressed(`Voxel/Geometry/${geometry}.alsarc.zs`)).files.get(`${geometry}.al__gen__VoxelGeometry.bgyml`));
      assert.deepEqual((description["MaterialList"] as Record<string, TaggedJson>[]).map((material) => [material["Name"], material["Type"]]), [[actor === side ? "VoxelNPC012" : "VoxelNPC000", "Material"]], "the model's own colour, or the game's body's");
      boxes.push(["AABBMin", "AABBMax"].flatMap((key) => ["X", "Y", "Z"].map((axis) => Number(((description[key] as Record<string, Record<string, number>>)[axis] ?? {})["$f32"]))));

      // Each member of the mod has its room, at least its size and the rule of its kind.
      const roomIn = (name: string, member: string): number => (roomOf(table, member) ?? 0) - (packOf(name).get(member)?.length ?? Infinity);
      for (const name of [actor, anchor, body]) {
        for (const member of packOf(name).keys()) {
          assert.ok(!member.includes(name) || (roomOf(table, member) ?? 0) > 0, member);
        }
        assert.ok(roomIn(name, `Actor/${name}.al__Actor__ActorParam.bgyml`) >= 836 + 48 * Object.keys(componentsOf(name)).length);
      }
      assert.ok(roomIn(actor, `Component/SubActor/${actor}.al__Actor__SubActorParam.bgyml`) >= 868 + 224 * 3);
      assert.ok(roomIn(anchor, `Component/SubActor/${anchor}.al__Actor__SubActorParam.bgyml`) >= 868 + 224);
      for (const scenario of [1, 2, 3]) {
        const preload = encodeTaggedValue(readByml(uncompressed(`SystemData/PreLoadList/RaceLevelStage_${scenario}.byml.zs`)).root ?? { kind: "array", items: [] });
        assert.ok(Array.isArray(preload));
        for (const line of [`Pack/Actor/${actor}.pack`, `Pack/Actor/${eyes}.pack`, `Pack/Actor/${legs}.pack`, `Pack/Actor/${anchor}.pack`, `Pack/Actor/${body}.pack`, `Voxel/Geometry/${geometry}.alsarc`]) {
          assert.equal(preload.filter((item) => item === line).length, 1, `scenario ${scenario}: ${line}`);
        }
      }
    }
    // The shape is around the eyes (the game's place, 3.71 m up and 1.04 m in front; the side copy's, 2.5 m and 1.6 m),
    // already turned as its character is: a quarter turn puts its front (+Z) to +X. Its box is on its cells (0.5 m), and
    // its high side may have one empty cell more (an odd grid: core/voxel/voxelGrid.ts).
    const near = (actual: number[] | undefined, expected: number[]): void =>
      expected.forEach((value, axis) => {
        const more = (actual?.[axis] ?? NaN) - value;
        assert.ok(more >= -0.51 && more <= (axis < 3 ? 0.51 : 1.01), `${actual?.join(", ") ?? ""}`);
      });
    near(boxes[0], [-2.5, 1 - 3.71, 0.5 - 1.04, 2.5, 5 - 3.71, 1.5 - 1.04]);
    near(boxes[1], [0.5 - 1.6, 1 - 2.5, -2.5, 1.5 - 1.6, 5 - 2.5, 2.5]);

    assert.throws(() => apply([copy("cranky", box, { copyOf: CRANKY, fromMap: "RaceLevelStage" })]), /is not a voxel NPC/);
    assert.throws(() => apply([copy("missing", { models: ["other.stl"] })]), /has no asset "other.stl"/);
    assert.throws(() => apply([copy("large", box, { set: { Scale: { X: { $f32: 2 }, Y: { $f32: 2 }, Z: { $f32: 2 } } } })]), /keeps its size/);
  });
}

if (!("skipReason" in configured)) {
  test("a talking character's copy leaves out the fields its operation takes away: all its links, or one of them", () => {
    const copyOfCranky = (idSeed: string, remove: string[]): TaggedJson => ({ operation: "addTalkingNpc", map: "RaceLevelStage", copyOf: CRANKY, idSeed, moveTo: { X: 0, Y: 0, Z: 0 }, line: "Hello!", remove });
    const result = applyBnzonPatch(parseBnzon(patchText([copyOfCranky("all", []), copyOfCranky("none", ["Links"]), copyOfCranky("one", ["Links.BananamondSub"])])), configured.romfs);
    const map = readByml(readSarc(decompressZstd(result.files.get("StageData/RaceLevelStage.alsarc.zs") ?? new Uint8Array())).files.get("RaceLevelStage.byml") ?? new Uint8Array()).root;
    assert.ok(map !== null);
    const list = valueAt(map, "0.ObjectList");
    assert.ok(Array.isArray(list));
    const [all, none, one] = list.slice(-3).map((object) => object as Record<string, unknown>);
    const linkNames = (object: Record<string, unknown> | undefined): string[] => Object.keys((object?.["Links"] ?? {}) as object).sort();
    assert.ok(linkNames(all).includes("BananamondSub"), "the game's Cranky holds his banana");
    assert.equal(none?.["Links"], undefined);
    assert.deepEqual(linkNames(one), linkNames(all).filter((name) => name !== "BananamondSub"));
    assert.ok(linkNames(one).length > 0);
  });
}
