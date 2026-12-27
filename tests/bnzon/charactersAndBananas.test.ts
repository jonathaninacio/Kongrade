/** The bananas and the characters of a patch, as the patcher reads them. A mistake is refused. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { THIRD_LINE_SUFFIX } from "../../core/bnzon/characterTypes.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import type { JsonObject, JsonValue } from "../../core/formats/json.ts";
import { BANANA_DIALOGUE_LINES } from "../../core/patcher/dialogues/bananaDialogue.ts";
import { BANANA, BANANA_GIVER, MONKEY } from "../support/bananaPatches.ts";
import { givenFields } from "../support/givenFields.ts";
import { objectAt, withJsonAt } from "../support/jsonQuery.ts";
import { racePatchText } from "../support/madeFiles.ts";
import { sublayerText } from "../support/sublayerTexts.ts";

test("banana names and balloon lines are checked when the patch is read", () => {
  assert.throws(() => parseBnzon(racePatchText([{ ...BANANA, name: "Two\nlines" }])), /printable text/);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, line: "a\nb\nc" }])), /a balloon has 1 or 2 lines/);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, line: "x".repeat(39) }])), /a balloon has 1 or 2 lines/);
  const conversation = { ...MONKEY, talk: "message", messageModel: "x_TalkMessage" };
  assert.throws(
    () => parseBnzon(racePatchText([{ ...conversation, line: "a", afterSwitch: { line: "x".repeat(39) } }])),
    /afterSwitch\.line: a balloon has 1 or 2 lines/,
  );
  assert.doesNotThrow(() => parseBnzon(racePatchText([{ ...conversation, line: "a\nb\nc\n\nd" }])));
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, lines: { XXzz: "a" } }])), /"XXzz" is not a language of the game/);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, lines: { EUfr: "x".repeat(39) } }])), /lines\.EUfr: a balloon has 1 or 2 lines/);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, lines: { EUfr: "" } }])), /lines\.EUfr must be a text/);
  assert.throws(() => parseBnzon(racePatchText([{ ...conversation, line: "a\nb\nc\nd" }])), /a conversation has 1 to 6 pages/);
  assert.doesNotThrow(() => parseBnzon(racePatchText([{ ...conversation, line: Array.from({ length: 6 }, () => "x".repeat(44)).join("\n\n") }])));
  assert.throws(
    () => parseBnzon(racePatchText([{ ...conversation, line: "a", lines: { JPja: "あ".repeat(27) } }])),
    /lines\.JPja: a conversation has .* at most 26 characters/,
  );
  // Each language has its own longest text, as in the fields of the editor: 52 characters in Thai, 20 in Japanese.
  // The codes [[…]] do not count.
  assert.doesNotThrow(() => parseBnzon(racePatchText([{ ...MONKEY, lines: { THth: "ก".repeat(52), JPja: "あ".repeat(20) } }])));
  assert.throws(
    () => parseBnzon(racePatchText([{ ...MONKEY, lines: { THth: "ก".repeat(53) } }])),
    /lines\.THth: a balloon has 1 or 2 lines of at most 52/,
  );
  assert.throws(
    () => parseBnzon(racePatchText([{ ...MONKEY, lines: { JPja: "あ".repeat(21) } }])),
    /lines\.JPja: a balloon has 1 or 2 lines of at most 20/,
  );
  assert.doesNotThrow(() => parseBnzon(racePatchText([{ ...MONKEY, line: `[[0.3:0002]]${"x".repeat(38)}[[0.3:ffff]]` }])));
  assert.throws(
    () => parseBnzon(racePatchText([{ ...MONKEY, moreBalloons: [{ key: "SwitchLow", lines: { THth: "ก".repeat(53) }, line: "a" }] }])),
    /moreBalloons\[0\]\.lines\.THth/,
  );
});

test("a conversation's third line is read and checked as a conversation, and only a conversation has one", () => {
  const conversation = { ...MONKEY, talk: "message", messageModel: "x_TalkMessage", line: "a" };
  const read = parseBnzon(racePatchText([{ ...conversation, thirdLine: { line: "Third.", lines: { EUfr: "Troisième." } } }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.thirdLine, { line: "Third.", lines: { EUfr: "Troisième." } });
  const without = parseBnzon(racePatchText([conversation])).operations[0];
  assert.ok(without?.operation === "addTalkingNpc" && without.thirdLine === null);
  assert.doesNotThrow(() => parseBnzon(racePatchText([{ ...conversation, thirdLine: { line: "a\nb\nc\n\nd" } }])));
  assert.throws(() => parseBnzon(racePatchText([{ ...conversation, thirdLine: { line: "a\nb\nc\nd" } }])), /thirdLine\.line: a conversation has 1 to 6 pages/);
  assert.throws(() => parseBnzon(racePatchText([{ ...conversation, thirdLine: "Third." }])), /thirdLine must be an object/);
  assert.throws(
    () => parseBnzon(racePatchText([{ ...MONKEY, thirdLine: { line: "Third." } }])),
    /only a conversation \(talk "message"\) has a third line/,
  );
});

test("a talking character's fields to take away are read as field paths", () => {
  const read = parseBnzon(racePatchText([{ ...MONKEY, remove: ["Links", "Links.SwitchSaveAppear"] }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.remove, [["Links"], ["Links", "SwitchSaveAppear"]]);
  const plain = parseBnzon(racePatchText([MONKEY])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && plain.remove.length === 0);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, remove: "Links" }])), /remove must be a list of texts/);
});

test("a talking character's sub-actors to leave out are read; the patcher chooses its actor", () => {
  const read = parseBnzon(racePatchText([{ ...MONKEY, withoutSubActors: ["Npc2KongTalkerVoidPod"] }])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc");
  assert.deepEqual(read.withoutSubActors, ["Npc2KongTalkerVoidPod"]);
  const plain = parseBnzon(racePatchText([MONKEY])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && plain.withoutSubActors.length === 0);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, withoutSubActors: "Pod" }])), /withoutSubActors must be a list of texts/);
  assert.throws(() => parseBnzon(racePatchText([{ ...MONKEY, withoutSubActors: ["Pod", "Pod"] }])), /names a sub-actor twice/);
  // A silhouette that the author made.
  const silhouetted = (silhouette: JsonValue, more: JsonObject = {}): JsonValue => ({ ...MONKEY, silhouette, ...more });
  const shaped = parseBnzon(racePatchText([silhouetted({ models: ["a/one.stl", "two.STL"] })])).operations[0];
  assert.ok(shaped?.operation === "addTalkingNpc");
  assert.deepEqual(givenFields(shaped.silhouette), { models: ["a/one.stl", "two.STL"] });
  assert.ok(plain?.operation === "addTalkingNpc" && plain.silhouette === null);
  assert.throws(() => parseBnzon(racePatchText([silhouetted("one.stl")])), /silhouette must be an object/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: [] })])), /at least one STL/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["../one.stl"] })])), /models/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["one.obj"] })])), /must be an STL file/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["one.stl", "one.stl"] })])), /names a file twice/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["one.stl"], gameBody: "kept" })])), /gameBody is not known/);
  assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["one.stl"] }, { withoutSubActors: ["Pod"] })])), /cannot be used together/);
  for (const field of ["UnitConfigName", "ObjectName", "ParameterClassName", "UnitConfig.ParameterConfigName"]) {
    assert.throws(() => parseBnzon(racePatchText([silhouetted({ models: ["one.stl"] }, { set: { [field]: "Other" } })])), /with a silhouette of the mod/);
  }
  assert.throws(
    () => parseBnzon(racePatchText([{ ...MONKEY, withoutSubActors: ["Pod"], set: { ObjectName: "Other" } }])),
    /the patcher chooses "ObjectName" of a character without some of its sub-actors/,
  );
});

test("the character that gives a banana is read when the patch is read", () => {
  const given = parseBnzon(racePatchText([{ ...BANANA, givenBy: "npc" }])).operations[0];
  assert.ok(given?.operation === "addBanana" && given.givenBy === "npc");
  const placed = parseBnzon(racePatchText([BANANA])).operations[0];
  assert.ok(placed?.operation === "addBanana" && placed.givenBy === null);
  assert.throws(() => parseBnzon(racePatchText([{ ...BANANA, givenBy: 3 }])), /givenBy/);
});

test("a banana giver is a conversation of three lines, and the patcher chooses its actor and parameter file", () => {
  const read = parseBnzon(racePatchText([BANANA_GIVER])).operations[0];
  assert.ok(read?.operation === "addTalkingNpc" && read.givesBanana);
  const plain = parseBnzon(racePatchText([MONKEY])).operations[0];
  assert.ok(plain?.operation === "addTalkingNpc" && !plain.givesBanana);
  for (const broken of [
    withJsonAt(BANANA_GIVER, ["thirdLine"], undefined),
    withJsonAt(BANANA_GIVER, ["afterSwitch"], undefined),
    { ...BANANA_GIVER, afterSwitch: { line: "Here!" } },
    { ...MONKEY, givesBanana: true },
  ]) {
    assert.throws(() => parseBnzon(racePatchText([broken])), /givesBanana: a banana giver talks by conversation/);
  }
  for (const field of ["UnitConfigName", "ObjectName", "EventFileParamPath"]) {
    assert.throws(() => parseBnzon(racePatchText([{ ...BANANA_GIVER, set: { [field]: "Other" } }])), new RegExp(`the patcher chooses "${field}"`));
  }
});

test("the third line has the label the banana dialogue says", () => {
  assert.equal(THIRD_LINE_SUFFIX, BANANA_DIALOGUE_LINES.alreadyGiven);
});

test("a sublayer's banana names no floor: the patcher gives it", () => {
  const { map: _map, floor: _floor, ...rest } = objectAt(BANANA);
  assert.throws(() => parseBnzon(sublayerText([{ ...rest, floor: 1101 }])), /the patcher gives it/);
  const parsed = parseBnzon(sublayerText([{ ...rest, fromMap: "LakeLevelStage" }])).operations[0];
  assert.ok(parsed?.operation === "addBanana" && parsed.fromMap === "LakeLevelStage");
});

test("saveKept needs saveData", () => {
  const lone: JsonValue = {
    operation: "copySwitch",
    map: "RaceLevelStage",
    fromMap: "RaceLevelStage",
    fromList: "ObjectList",
    objectId: "x",
    link: "Links.SaveDestroyedOn.0",
    idSeed: "s",
    saveKept: true,
  };
  assert.throws(() => parseBnzon(racePatchText([lone])), /"saveKept" keeps the switch's own save case: it needs "saveData": true/);
});
