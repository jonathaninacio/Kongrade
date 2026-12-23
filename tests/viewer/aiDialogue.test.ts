/**
 * An NPC's texts for the AI (editor/viewer/aiDialogue.ts): the Dialogue tab's Types, its lines held to each language's
 * shape, a banana giver's name, Clear all, and the game's Japanese texts never shown.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { dialogueOffer, dialogueView, gameNameView, textsFileForAi, withNameChanged, withNpcTextsChanged } from "../../editor/viewer/aiDialogue.ts";
import { BANANA_NAME } from "../../editor/viewer/bananaName.ts";
import { CHECKPOINT_NAME } from "../../editor/viewer/checkpointName.ts";
import { nameKindOfAsset } from "../../editor/viewer/gameNameKinds.ts";
import { GAME_LANGUAGES, readTextsFile } from "../../editor/viewer/gameTexts.ts";
import { textsFileName, withTextsFileImported } from "../../editor/viewer/modTexts.ts";
import type { CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import { newSublayer, withPlacement, type ModDocument } from "../../editor/viewer/modDocument.ts";
import { newDialogue, type NpcDialogue } from "../../editor/viewer/npcDialogue.ts";

type Asset = Pick<CatalogueAsset, "element" | "leftOutLinks">;

function npc(unitName: string, eventFile: string): Asset {
  return { element: { className: "NpcMonkey", unitName, fields: { EventFileParamPath: eventFile } } } as unknown as Asset;
}

function withNpc(): { document: ModDocument; id: string } {
  const document = withPlacement(newSublayer(), { assetKey: "Stage|1|npc", label: "Monkey", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return { document, id: document.placements.at(-1)?.id ?? "" };
}

const GAME: NpcDialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hello there!", TalkBalloon_SwitchOn: "Thanks!" }, JPja: { TalkBalloon: "x" } }, []);

const dialogueOfId = (document: ModDocument, id: string): NpcDialogue | undefined => document.placements.find((placement) => placement.id === id)?.dialogue;

test("the Dialogue tab's Types: an NPC's own, one balloon, a conversation, a scene, a banana in a sublayer only", () => {
  assert.deepEqual(dialogueOffer(npc("NpcMonkey", "SimpleBalloon_2Balloon"), "sublayer"), { own: "balloon2", kinds: ["balloon2", "balloon", "conversation", "scene", "banana"] });
  assert.deepEqual(dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "gameLayer"), { own: "balloon", kinds: ["balloon", "conversation", "scene"] });
  // The building-site Grumpy plays its own dialogue whatever we make: neither a scene nor a banana.
  assert.deepEqual(dialogueOffer(npc("Npc2KongConstructionBossKong", "SimpleBalloon_Balloon"), "sublayer"), { own: "balloon", kinds: ["balloon", "conversation"] });
  // An NPC that talks its own way: only to give a banana, and only in a sublayer.
  assert.deepEqual(dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"), { own: null, kinds: ["banana"] });
  assert.equal(dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "gameLayer"), null);
  assert.equal(dialogueOffer(undefined, "sublayer"), null);
});

test("an NPC's lines: from the game's, one language at a time, held to the balloon's shape", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const changed = withNpcTextsChanged(document, id, { language: "EUfr", lines: { TalkBalloon: "Salut !\nTu vas bien ?" } }, offer, GAME).document;
  const dialogue = dialogueOfId(changed, id);
  assert.equal(dialogue?.lines[0]?.texts.EUfr, "Salut !\nTu vas bien ?");
  assert.equal(dialogue?.lines[0]?.texts.USen, "Hello there!");
  // A third line joins the second, as the tab's two fields hold it.
  const three = withNpcTextsChanged(document, id, { language: "USen", lines: { TalkBalloon: "One\nTwo\nThree" } }, offer, GAME).document;
  assert.equal(dialogueOfId(three, id)?.lines[0]?.texts.USen, "One\nTwo Three");
  assert.throws(() => withNpcTextsChanged(document, id, { language: "USen", lines: { TalkBalloon: "x".repeat(39) } }, offer, GAME), /does not fit in English \(America\): 2 line\(s\) of at most 38/);
  assert.throws(() => withNpcTextsChanged(document, id, { language: "USen", lines: { TalkMessage: "Hi" } }, offer, GAME), /A balloon has no line TalkMessage/);
  assert.throws(() => withNpcTextsChanged(document, id, { lines: { TalkBalloon: "Hi" } }, offer, GAME), /language must be one of/);
  assert.throws(() => withNpcTextsChanged(document, id, { kind: "balloon3" }, offer, GAME), /kind must be one of balloon, conversation, scene, banana/);
  assert.throws(() => withNpcTextsChanged(document, id, { language: "USen", bananaName: "Gold" }, offer, GAME), /Only an NPC that gives a banana/);
  assert.throws(() => withNpcTextsChanged(document, id, { kind: "balloon" }, null, GAME), /has no Dialogue tab/);
  // The game's Japanese texts are never shown to the AI.
  assert.deepEqual((dialogueView(GAME) as { lines: { texts: Record<string, string> }[] }).lines[0]?.texts, { USen: "Hello there!", JPja: "(filled, not shown)" });
});

test("a conversation's pages, a banana giver's name, and Clear all", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const made = withNpcTextsChanged(document, id, { kind: "conversation", language: "USen", lines: { TalkMessage: "Page one.\n\n\n\nPage two." } }, offer, GAME);
  assert.equal(dialogueOfId(made.document, id)?.kind, "conversation");
  assert.equal(dialogueOfId(made.document, id)?.lines[0]?.texts.USen, "Page one.\n\nPage two.");
  const banana = withNpcTextsChanged(made.document, id, { kind: "banana", language: "USen", lines: { BananaGiving: "Take it!" }, bananaName: "Golden peel" }, offer, null).document;
  assert.deepEqual([dialogueOfId(banana, id)?.kind, dialogueOfId(banana, id)?.bananaName?.USen, dialogueOfId(banana, id)?.lines[1]?.texts.USen], ["banana", "Golden peel", "Take it!"]);
  assert.throws(() => withNpcTextsChanged(banana, id, { language: "USen", bananaName: "x".repeat(36) }, offer, null), /1 line\(s\) of at most 35/);
  const cleared = withNpcTextsChanged(banana, id, { clear: true }, offer, null).document;
  assert.deepEqual([dialogueOfId(cleared, id)?.lines.every((line) => Object.keys(line.texts).length === 0), dialogueOfId(cleared, id)?.bananaName], [true, {}]);
  // An NPC that talks its own way starts as a new banana giver, its texts empty.
  const cranky = withNpcTextsChanged(document, id, { kind: "banana" }, dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"), null).document;
  assert.deepEqual([dialogueOfId(cranky, id)?.kind, dialogueOfId(cranky, id)?.lines.length], ["banana", 3]);
  assert.throws(() => withNpcTextsChanged(document, id, { language: "USen", lines: {} }, dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"), null), /choose kind banana first/);
});

test("a game banana's name: from the game's, one line held to the language's length, Clear all", () => {
  const { document, id } = withNpc();
  const banana = { element: { list: "ObjectList", unitName: "Bananamond" } } as unknown as Asset;
  assert.equal(nameKindOfAsset(banana), BANANA_NAME);
  assert.equal(nameKindOfAsset({ element: { list: "ObjectList", unitName: "BananamondDummy" } } as unknown as Asset), null);
  const game = { texts: { USen: "Up the Tree", JPja: "x" } };
  const named = withNameChanged(document, id, { language: "EUfr", name: "La banane de l'IA" }, BANANA_NAME, BANANA_NAME, game);
  const name = named.placements.find((placement) => placement.id === id)?.bananaName;
  assert.deepEqual(name?.texts, { USen: "Up the Tree", JPja: "x", EUfr: "La banane de l'IA" });
  assert.deepEqual(gameNameView(game), { USen: "Up the Tree", JPja: "(filled, not shown)" });
  assert.throws(() => withNameChanged(document, id, { language: "USen", name: "x".repeat(36) }, BANANA_NAME, BANANA_NAME, game), /1 line\(s\) of at most 35/);
  assert.throws(() => withNameChanged(document, id, { language: "USen", name: "Two\nlines" }, BANANA_NAME, BANANA_NAME, game), /does not fit/);
  assert.throws(() => withNameChanged(document, id, { name: "Gold" }, BANANA_NAME, BANANA_NAME, game), /language must be one of/);
  assert.throws(() => withNameChanged(document, id, { language: "USen", name: "Gold" }, BANANA_NAME, null, game), /has no such name: only a copy of a game banana/);
  const cleared = withNameChanged(named, id, { clear: true }, BANANA_NAME, BANANA_NAME, null);
  assert.deepEqual(cleared.placements.find((placement) => placement.id === id)?.bananaName, { texts: {} });
});

test("a game checkpoint's name: kept apart from a banana's, one line of its own length, only for a checkpoint", () => {
  const { document, id } = withNpc();
  for (const unitName of ["CheckPoint", "CheckPointTmp"]) {
    assert.equal(nameKindOfAsset({ element: { list: "ObjectList", unitName } } as unknown as Asset), CHECKPOINT_NAME);
  }
  assert.equal(nameKindOfAsset({ element: { list: "AreaList", unitName: "CheckPoint" } } as unknown as Asset), null);
  const game = { texts: { USen: "Center of the Divide" } };
  const named = withNameChanged(document, id, { language: "USen", name: "The Red Pier" }, CHECKPOINT_NAME, CHECKPOINT_NAME, game);
  const placement = named.placements.find((candidate) => candidate.id === id);
  assert.deepEqual([placement?.checkpointName, placement?.bananaName], [{ texts: { USen: "The Red Pier" } }, undefined]);
  assert.throws(() => withNameChanged(document, id, { language: "USen", name: "x".repeat(37) }, CHECKPOINT_NAME, CHECKPOINT_NAME, game), /1 line\(s\) of at most 36/);
  assert.throws(() => withNameChanged(document, id, { language: "USen", name: "Pier" }, CHECKPOINT_NAME, BANANA_NAME, game), /only a copy of a game checkpoint/);
  // Translated elsewhere: its texts go out and come back.
  const file = textsFileForAi(named, id, "USen").replace(/(==== CHECKPOINT [\s\S]*?>> EUfr[^\n]*\n)/, "$1Le quai rouge\n");
  const back = withTextsFileImported(named, id, file);
  assert.equal(back.changed, 1);
  assert.deepEqual(back.document.placements.find((candidate) => candidate.id === id)?.checkpointName, { texts: { USen: "The Red Pier", EUfr: "Le quai rouge" } });
});

test("the file of texts for the AI: the game's Japanese left empty, then filled and imported back", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const made = withNpcTextsChanged(document, id, { language: "EUfr", lines: { TalkBalloon: "Salut !" } }, offer, GAME).document;
  const file = textsFileForAi(made, id, "EUfr");
  assert.match(file, /from the French \(France\) text \(EUfr\)/);
  const japanese = file.split("\n").findIndex((line) => line.startsWith(">> JPja"));
  // The game's "x" is not in the file: the line after the marker is the next language's.
  assert.match(file.split("\n")[japanese + 1] ?? "", /^>> KRko/);
  const filled = file.replace(/(>> JPja[^\n]*\n)/, "$1こんにちは\n").replace(/(>> EUde[^\n]*\n)/, `$1${"x".repeat(40)}\n`);
  const back = withTextsFileImported(made, id, filled);
  assert.deepEqual([back.changed, back.refused], [1, 1]);
  assert.equal(dialogueOfId(back.document, id)?.lines[0]?.texts.JPja, "こんにちは");
  assert.throws(() => textsFileForAi(made, id, "JPja"), /source must be one of/);
  assert.throws(() => textsFileForAi(document, id, "USen"), /no texts yet/);
  assert.throws(() => withTextsFileImported(made, id, "hello"), /not a file of texts/);
});

test("each element has a file of texts of its own: nothing of the others goes out, nothing of the others changes", () => {
  const first = withNpc();
  const second = withPlacement(first.document, { assetKey: "Stage|1|point", label: "Le quai : arrivée", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  const point = second.placements.at(-1)?.id ?? "";
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const talking = withNpcTextsChanged(second, first.id, { language: "USen", lines: { TalkBalloon: "Hello you" } }, offer, GAME).document;
  const document = withNameChanged(talking, point, { language: "USen", name: "The Red Pier" }, CHECKPOINT_NAME, CHECKPOINT_NAME, { texts: {} });
  // The checkpoint's file: its name in the 17 languages, and no word about anything else.
  const file = textsFileForAi(document, point, "USen");
  assert.deepEqual([...readTextsFile(file).keys()], [point]);
  assert.equal(file.split("\n").filter((line) => line.startsWith(">> ")).length, GAME_LANGUAGES.length);
  assert.ok(!file.includes("Hello you") && !file.includes("NPC") && !file.includes("banana"));
  // The NPC's own file has its lines only.
  const npcFile = textsFileForAi(document, first.id, "USen");
  assert.ok(npcFile.includes("Hello you") && !npcFile.includes("The Red Pier"));
  // Put back into its own element only, even from a file that held several (those written before 2026-12-22).
  const both = `${npcFile.replace("Hello you", "Changed").replace(/\n==== END[\s\S]*/, "\n")}${file.slice(file.indexOf("==== CHECKPOINT " + point)).replace(/(>> EUfr[^\n]*\n)/, "$1Le quai rouge\n")}`;
  const back = withTextsFileImported(document, point, both);
  assert.equal(back.changed, 1);
  assert.equal(dialogueOfId(back.document, first.id), dialogueOfId(document, first.id));
  assert.throws(() => withTextsFileImported(document, first.id, file), /not the one of Monkey/);
  // Its name proposes one file per element, in plain letters.
  assert.equal(textsFileName({ id: "p346", label: "Le quai : arrivée" }), "Le quai arrivee p346");
  assert.match(textsFileName({ id: "p9", label: "é".repeat(200) }), /^[\w .-]{1,80}$/);
});

test("Clear all on an NPC without its dialogue yet empties the game's lines too", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const cleared = withNpcTextsChanged(document, id, { clear: true, language: "EUfr", lines: { TalkBalloon: "Salut !" } }, offer, GAME).document;
  assert.deepEqual(dialogueOfId(cleared, id)?.lines[0]?.texts, { EUfr: "Salut !" });
});
