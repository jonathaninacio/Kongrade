/** The bananas of a mod in its patch: those placed, and those that a character gives. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { BnzonOperation } from "../../../core/bnzon/bnzonTypes.ts";
import type { AddBananaOperation, AddTalkingNpcOperation } from "../../../core/bnzon/characterTypes.ts";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import type { CapturedElement, CatalogueAsset } from "../../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument, ModPlacement } from "../../../editor/viewer/document/modDocument.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { newGameLayer } from "../../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../../editor/viewer/document/placementList.ts";
import { readModDocument } from "../../../editor/viewer/document/read/readModDocument.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { scriptTargetOf } from "../../../editor/viewer/export/scriptedMod.ts";
import type { DialogueLine, NpcDialogue } from "../../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { asSaved } from "../../support/asSaved.ts";
import { asset, bareSublayer, elementAt, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { present } from "../../support/present.ts";

const ZEBRA: CapturedElement = {
  ...elementAt("zebra", [5, 0, 5]),
  className: "Npc2AnimalTalkerZebra",
  unitName: "Npc2AnimalTalkerZebra",
  fields: { EventFileParamPath: "SimpleBalloon_Balloon" },
};
/** This character talks its own way in the game. */
const CRANKY: CapturedElement = {
  ...ZEBRA,
  id: "cranky",
  className: "Npc2KongTalkerCrankyKong",
  unitName: "Npc2KongTalkerCrankyKong",
  fields: { EventFileParamPath: "SimpleTalkGetBanana_Balloon" },
};
const OFFER: DialogueLine = { key: "BananaOffer", texts: { USen: "I have a banana for you.", EUfr: "J'ai une banane pour toi." }, switch: null };
const GIVING: DialogueLine = { key: "BananaGiving", texts: { USen: "Here it is!" }, switch: null };
const ALREADY_GIVEN: DialogueLine = { key: "BananaAlreadyGiven", texts: { EUfr: "Tu as deja eu la mienne." }, switch: null };
const GIVER: NpcDialogue = {
  kind: "banana",
  bananaName: { USen: "Banana of H", EUfr: "Banane de H" },
  lines: [OFFER, GIVING, ALREADY_GIVEN],
};

/** A sublayer with the character "H", which gives a banana. */
function withGiver(dialogue: NpcDialogue): ModDocument {
  const sublayer = withModInfo(bareSublayer(), INFO);
  return withPlacement(sublayer, { assetKey: "giver", label: "H", position: [8, -20, 1], rotation: [0, 90, 0], scale: [1, 1, 1], dialogue });
}

function exportedWith(character: CapturedElement, mod: ModDocument): ReturnType<typeof modPatch> {
  return modPatch(mod, () => ({ ...asset("giver", character), stage: "IceLevelStage" }), VERSIONS);
}

/** The character that gives and its banana, as the patcher reads them: the first two operations of the patch. */
function giverAndBananaIn({ text }: { readonly text: string }): { readonly talking: AddTalkingNpcOperation; readonly banana: AddBananaOperation } {
  const [talking, banana] = parseBnzon(text).operations;
  assert.ok(talking?.operation === "addTalkingNpc" && banana?.operation === "addBanana");
  return { talking, banana };
}

test("a character that gives a banana says its three lines, with a parameter file that the patcher names", () => {
  const made = exportedWith(ZEBRA, withGiver(GIVER));
  assert.deepEqual([made.blocker, made.pending], [null, []]);
  const { talking } = giverAndBananaIn(made);
  assert.equal(talking.givesBanana, true);
  assert.deepEqual([talking.fromMap, talking.copyOf, talking.talk], ["IceLevelStage", "zebra", "message"]);
  assert.equal(talking.line, "I have a banana for you.");
  assert.deepEqual([talking.afterSwitch?.talk, talking.afterSwitch?.line], ["message", "Here it is!"]);
  assert.deepEqual([talking.thirdLine?.line, talking.thirdLine?.lines], ["Tu as deja eu la mienne.", { EUfr: "Tu as deja eu la mienne." }]);
  const fields = talking.set.map(({ field }) => field.join("."));
  assert.ok(fields.includes("Rotate.Y") && !fields.includes("EventFileParamPath"), fields.join(", "));
});

test("the banana that a character gives is held by it, 1.5 m above it and 4.7 m behind it", () => {
  const mod = withGiver(GIVER);
  const made = exportedWith(ZEBRA, mod);
  const { talking, banana } = giverAndBananaIn(made);
  assert.deepEqual([banana.fromMap, banana.copyOf], ["LakeLevelStage", "6c3149fc-ebc4-4a53-8dc5-a0648cc25dbb"]);
  assert.deepEqual([banana.givenBy, banana.saveData], [talking.idSeed, true]);
  assert.ok(mod.kind === "sublayer");
  const [x, y, z] = mod.arrival.position;
  assert.deepEqual(banana.moveTo, [8 - x, -20 + 1.5 - y, 1 - 4.7 - z].map(dataNumber));
  assert.deepEqual([banana.name, banana.names], ["Banana of H", { USen: "Banana of H", EUfr: "Banane de H" }]);
  const preload = parseBnzon(made.text).operations.find((operation) => operation.operation === "addPreloadEntries");
  assert.ok(preload?.operation === "addPreloadEntries" && preload.entries.includes("Model/BananamondSub.BananamondSub.bfres"));
});

test("a banana without a name takes the one of the character that gives it", () => {
  const { banana } = giverAndBananaIn(exportedWith(ZEBRA, withGiver({ ...GIVER, bananaName: {} })));
  assert.deepEqual([banana.name, banana.names], ["Banana of H", null]);
});

test("a character that talks its own way in the game can give a banana too", () => {
  const { talking } = giverAndBananaIn(exportedWith(CRANKY, withGiver(GIVER)));
  assert.equal(talking.givesBanana, true);
  assert.ok(!talking.set.some(({ field }) => field.join(".") === "EventFileParamPath"));
});

test("to the scripts, a character that gives a banana is a giver", () => {
  const mod = withGiver(GIVER);
  assert.equal(scriptTargetOf(mod, () => asset("giver", ZEBRA), mod.placements[0]?.id ?? "")?.kind, "giver");
});

test("the export waits for a line that has no text in any language", () => {
  const unwritten: NpcDialogue = { ...GIVER, lines: [OFFER, { ...GIVING, texts: {} }, ALREADY_GIVEN] };
  assert.deepEqual(exportedWith(ZEBRA, withGiver(unwritten)).blocker, { kind: "bananaLines", labels: ["H"] });
});

const GAME_BANANA = { ...elementAt("banana", [5, 0, 5]), className: "Bananamond", unitName: "BananamondSub" };
const GAME_CHECKPOINT = { ...elementAt("post", [5, 0, 5]), className: "CheckPoint", unitName: "CheckPoint" };
const COLLECTED = new Map<string, CatalogueAsset>([
  ["banana", { ...asset("banana", GAME_BANANA), stage: "LakeLevelStage" }],
  ["post", { ...asset("post", GAME_CHECKPOINT), stage: "BranchLevelStage" }],
]);
const COPY_OF_BANANA = { assetKey: "banana", label: "Banana", position: [8, -20, 1], rotation: [0, 90, 0], scale: [1, 1, 1] } as const;
const COPY_OF_CHECKPOINT = { ...COPY_OF_BANANA, assetKey: "post", label: "Checkpoint" } as const;

/** The first operation of the patch of a mod with one copy. The mod is saved and read again. */
function operationOf(mod: ModDocument, copy: Omit<ModPlacement, "id" | "pinned">): BnzonOperation {
  const document = readModDocument(asSaved(withPlacement(mod, copy)), "mod");
  const { text } = modPatch(document, ({ assetKey }) => COLLECTED.get(assetKey), VERSIONS);
  return present(parseBnzon(text).operations[0]);
}

test("a banana of the game in a sublayer is a new one to collect: the save keeps it, and it has its name in each language", () => {
  const sublayer = withModInfo(bareSublayer(), INFO);
  const names = { USen: "Deep down", EUfr: "Tout en bas" };
  const named = operationOf(sublayer, { ...COPY_OF_BANANA, bananaName: { texts: names } });
  assert.ok(named.operation === "addBanana");
  assert.deepEqual([named.fromMap, named.copyOf, named.saveData], ["LakeLevelStage", "banana", true]);
  assert.deepEqual([named.name, named.names], ["Deep down", names]);
  assert.ok(named.set.some(({ field }) => field.join(".") === "Rotate.Y"));
  // The names of the game may not be read yet. The label of the copy is then its name in every language.
  const unnamed = operationOf(sublayer, COPY_OF_BANANA);
  assert.ok(unnamed.operation === "addBanana");
  assert.deepEqual([unnamed.name, unnamed.names], ["Banana", null]);
});

test("a checkpoint of the game is a copy with its names, or with its label when it has no name", () => {
  const sublayer = withModInfo(bareSublayer(), INFO);
  const names = { USen: "The Pier", EUfr: "Le quai" };
  const named = operationOf(sublayer, { ...COPY_OF_CHECKPOINT, checkpointName: { texts: names } });
  assert.deepEqual(named.operation === "copyObject" && named.checkpointName, { name: "The Pier", names });
  const cleared = operationOf(sublayer, { ...COPY_OF_CHECKPOINT, checkpointName: { texts: {} } });
  assert.deepEqual(cleared.operation === "copyObject" && cleared.checkpointName, { name: "Checkpoint", names: null });
});

test("in a layer of the game, a banana stays a plain copy: its floor is not known there", () => {
  const layer = withModInfo(newGameLayer("LakeLevelStage", 1, null), INFO);
  assert.equal(operationOf(layer, COPY_OF_BANANA).operation, "copyObject");
});
