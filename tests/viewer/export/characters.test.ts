/**
 * The characters of a mod that talk, in its patch: their balloons, their conversations and the switches of their lines.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { AddTalkingNpcOperation } from "../../../core/bnzon/characterTypes.ts";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import type { CapturedElement, CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { withSwitch } from "../../../editor/viewer/document/modSwitches.ts";
import { newGameLayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import type { DialogueLine, NpcDialogue, SwitchRef } from "../../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { asset, elementAt, INFO, VERSIONS } from "../../support/exportedMods.ts";

const MONKEY: CapturedElement = { ...elementAt("npc", [5, 0, 5]), className: "NpcSimple", unitName: "NpcMonkey" };
const LAYER = withModInfo(newGameLayer("RaceLevelStage", 3, null), INFO);
const FOREST = withSwitch(LAYER, "Forest");
const GLACIER = withSwitch(FOREST.document, "Glacier");

const BALLOON: NpcDialogue = {
  kind: "balloon",
  lines: [
    { key: "TalkBalloon", texts: { USen: "This is your exit.", EUfr: "Voici ta sortie." }, switch: null },
    { key: "TalkBalloon_SwitchOn", texts: { USen: "", EUfr: "" }, switch: null },
  ],
};
/** Two more balloons, and each one waits for its own switch of the mod. */
const THREE_BALLOONS: NpcDialogue = {
  kind: "balloon2",
  lines: [
    { key: "TalkBalloon", texts: { USen: "Hello." }, switch: null },
    { key: "TalkBalloon_SwitchLow", texts: { USen: "The forest is done." }, switch: { kind: "mod", id: FOREST.id } },
    { key: "TalkBalloon_SwitchHigh", texts: { USen: "", EUfr: "Le glacier aussi." }, switch: { kind: "mod", id: GLACIER.id } },
  ],
};
const HELLO: DialogueLine = { key: "TalkMessage", texts: { USen: "Hello.\n\nThe exit is below." }, switch: null };
const conversation = (secondLine: SwitchRef): NpcDialogue => ({
  kind: "conversation",
  lines: [HELLO, { key: "TalkMessage_SwitchOn", texts: { USen: "Off you go!" }, switch: secondLine }],
});

/** The mod with the monkey, which says a dialogue. */
function withMonkey(mod: ModDocument, dialogue: NpcDialogue): ModDocument {
  return withPlacement(mod, {
    assetKey: "npc",
    label: "Monkey",
    position: [8, 0, 1],
    rotation: [0, 90, 0],
    scale: [1, 1, 1],
    dialogue,
    waitAnim: 4,
  });
}

/** The patch of a mod with the monkey. Without another one, the monkey is as the rhinodrome has it. */
function exported(mod: ModDocument, monkey: Partial<CatalogueAsset> = {}): ReturnType<typeof modPatch> {
  return modPatch(mod, () => ({ ...asset("npc", MONKEY), ...monkey }), VERSIONS);
}

/** The operation that makes the monkey, as the patcher reads it. */
function talkingNpcIn({ text }: { readonly text: string }): AddTalkingNpcOperation {
  const talking = parseBnzon(text).operations.find((operation) => operation.operation === "addTalkingNpc");
  assert.ok(talking?.operation === "addTalkingNpc");
  return talking;
}

const fieldsSetBy = (npc: AddTalkingNpcOperation): string[] => npc.set.map(({ field }) => field.join("."));

test("a character with a balloon is a talking character, with its turn and its idle animation", () => {
  const talking = talkingNpcIn(exported(withMonkey(LAYER, BALLOON)));
  assert.deepEqual([talking.copyOf, talking.moveTo, talking.line], ["npc", [8, 0, 1], "This is your exit."]);
  assert.deepEqual(talking.lines, { USen: "This is your exit.", EUfr: "Voici ta sortie." });
  assert.equal(talking.afterSwitch, null, "a line without a text is not said");
  assert.equal(talking.fromMap, null, "a character of the map changed");
  const fields = fieldsSetBy(talking);
  assert.ok(fields.includes("WaitAnim") && fields.includes("Rotate.Y"), fields.join(", "));
});

test("a character with three balloons says the other two when their switches of the mod are on", () => {
  const made = exported(withMonkey(GLACIER.document, THREE_BALLOONS));
  assert.deepEqual(made.pending, []);
  const talking = talkingNpcIn(made);
  assert.deepEqual(talking.moreBalloons.map((balloon) => [balloon.key, balloon.line, balloon.lines]), [
    ["SwitchLow", "The forest is done.", { USen: "The forest is done." }],
    ["SwitchHigh", "Le glacier aussi.", { EUfr: "Le glacier aussi." }],
  ]);
  // The game says the "high" balloon as soon as the link without a number is on.
  const linkReading = (mod: { readonly id: string }): string | undefined =>
    new RegExp(`"Links\\.(\\w+)":\\s*\\[\\s*\\{\\s*"\\$node":\\s*"switch/${mod.id}"`).exec(made.text)?.[1];
  assert.deepEqual([linkReading(FOREST), linkReading(GLACIER)], ["NewSwitchEventChange2Save", "NewSwitchEventChangeSave"]);
});

test("a character of another map is copied from its own map", () => {
  const talking = talkingNpcIn(exported(withMonkey(LAYER, BALLOON), { stage: "BranchLevelStage" }));
  assert.equal(talking.fromMap, "BranchLevelStage");
});

test("a character made to talk by conversation has the event file of the conversations, and keeps its pages", () => {
  const talking = talkingNpcIn(exported(withMonkey(FOREST.document, conversation({ kind: "mod", id: FOREST.id }))));
  assert.deepEqual([talking.talk, talking.line, talking.messageModel], ["message", "Hello.\n\nThe exit is below.", null]);
  assert.deepEqual([talking.afterSwitch?.talk, talking.afterSwitch?.line], ["message", "Off you go!"]);
  const changes = new Map(talking.set.map(({ field, value }) => [field.join("."), value]));
  assert.equal(changes.get("EventFileParamPath"), "SimpleLookCameraTalk_LookCameraTalk");
  assert.ok(changes.has("Links.SwitchEventChangeSave"));
});

test("a line that waits for a switch of the game is left out, and nothing is said to be missing from the patch", () => {
  const made = exported(withMonkey(FOREST.document, conversation({ kind: "game", id: "7c2a5790" })));
  assert.deepEqual(made.pending, []);
});

test("a character that already talks by balloon keeps its event file", () => {
  const talker = { ...MONKEY, fields: { ...MONKEY.fields, EventFileParamPath: "SimpleBalloon_Balloon" } };
  const talking = talkingNpcIn(exported(withMonkey(LAYER, BALLOON), { element: talker }));
  assert.ok(!fieldsSetBy(talking).includes("EventFileParamPath"));
});
