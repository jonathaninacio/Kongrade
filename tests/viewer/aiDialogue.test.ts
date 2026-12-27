/**
 * The texts of the characters, as an AI reads and changes them (editor/viewer/aiActions/changeDialogue.ts).
 * The AI has the types of the tab "Dialogue", with the same limits in each language. It never sees the Japanese texts
 * of the game.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME_LANGUAGES } from "../../core/bnzon/gameLanguages.ts";
import { withDialogueChanged } from "../../editor/viewer/aiActions/changeDialogue.ts";
import { withNameChanged } from "../../editor/viewer/aiActions/changeName.ts";
import { dialogueView, gameNameView, textsFileForAi } from "../../editor/viewer/aiActions/shownTexts.ts";
import type { CatalogueAsset } from "../../editor/viewer/catalogue/capturedAsset.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { BANANA_NAME } from "../../editor/viewer/texts/bananaName.ts";
import { CHECKPOINT_NAME } from "../../editor/viewer/texts/checkpointName.ts";
import { dialogueOffer } from "../../editor/viewer/texts/dialogue/dialogueKinds.ts";
import { newDialogue, type NpcDialogue } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { textsFileName, withTextsFileImported } from "../../editor/viewer/texts/elementTexts.ts";
import { nameKindOfAsset } from "../../editor/viewer/texts/gameNameKinds.ts";
import { readTextsFile } from "../../editor/viewer/texts/textsFile/readTextsFile.ts";
import { oneElement } from "../support/inventedAsset.ts";

function npc(unitName: string, eventFile: string): CatalogueAsset {
  return oneElement({ className: "NpcMonkey", unitName, fields: { EventFileParamPath: eventFile } });
}

function withNpc(): { document: ModDocument; id: string } {
  const document = withPlacement(newSublayer(), { assetKey: "Stage|1|npc", label: "Monkey", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  return { document, id: document.placements.at(-1)?.id ?? "" };
}

const GAME: NpcDialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hello there!", TalkBalloon_SwitchOn: "Thanks!" }, JPja: { TalkBalloon: "x" } }, []);

const dialogueOfId = (document: ModDocument, id: string): NpcDialogue | undefined => document.placements.find((placement) => placement.id === id)?.dialogue;

test("the Dialogue tab's Types: an NPC's own, one balloon, a conversation, a scene, a banana in a sublayer only", () => {
  assert.deepEqual(dialogueOffer(npc("NpcMonkey", "SimpleBalloon_2Balloon"), "sublayer"), {
    own: "balloon2",
    kinds: ["balloon2", "balloon", "conversation", "scene", "banana"],
  });
  assert.deepEqual(dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "gameLayer"), { own: "balloon", kinds: ["balloon", "conversation", "scene"] });
  // The Grumpy of the building site always plays its own dialogue. So a mod can give it neither a scene nor a banana.
  assert.deepEqual(dialogueOffer(npc("Npc2KongConstructionBossKong", "SimpleBalloon_Balloon"), "sublayer"), {
    own: "balloon",
    kinds: ["balloon", "conversation"],
  });
  // A character that talks in its own way can only give a banana, and only in a sublayer.
  assert.deepEqual(dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"), { own: null, kinds: ["banana"] });
  assert.equal(dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "gameLayer"), null);
  assert.equal(dialogueOffer(undefined, "sublayer"), null);
});

test("an NPC's lines: from the game's, one language at a time, held to the balloon's shape", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const changed = withDialogueChanged(
    document,
    id,
    { language: "EUfr", lines: { TalkBalloon: "Salut !\nTu vas bien ?" } },
    { offer, gameDialogue: GAME },
  ).document;
  const dialogue = dialogueOfId(changed, id);
  assert.equal(dialogue?.lines[0]?.texts.EUfr, "Salut !\nTu vas bien ?");
  assert.equal(dialogue?.lines[0]?.texts.USen, "Hello there!");
  // A third line goes with the second one, because the tab has two fields.
  const three = withDialogueChanged(document, id, { language: "USen", lines: { TalkBalloon: "One\nTwo\nThree" } }, { offer, gameDialogue: GAME }).document;
  assert.equal(dialogueOfId(three, id)?.lines[0]?.texts.USen, "One\nTwo Three");
  assert.throws(
    () => withDialogueChanged(document, id, { language: "USen", lines: { TalkBalloon: "x".repeat(39) } }, { offer, gameDialogue: GAME }),
    /does not fit in English \(America\): 2 line\(s\) of at most 38/,
  );
  assert.throws(
    () => withDialogueChanged(document, id, { language: "USen", lines: { TalkMessage: "Hi" } }, { offer, gameDialogue: GAME }),
    /A balloon has no line TalkMessage/,
  );
  assert.throws(() => withDialogueChanged(document, id, { lines: { TalkBalloon: "Hi" } }, { offer, gameDialogue: GAME }), /language must be one of/);
  assert.throws(
    () => withDialogueChanged(document, id, { kind: "balloon3" }, { offer, gameDialogue: GAME }),
    /kind must be one of balloon, conversation, scene, banana/,
  );
  assert.throws(
    () => withDialogueChanged(document, id, { language: "USen", bananaName: "Gold" }, { offer, gameDialogue: GAME }),
    /Only an NPC that gives a banana/,
  );
  assert.throws(() => withDialogueChanged(document, id, { kind: "balloon" }, { offer: null, gameDialogue: GAME }), /has no Dialogue tab/);
  // The AI never sees the Japanese texts of the game.
  assert.deepEqual(dialogueView(GAME).lines[0]?.texts, { USen: "Hello there!", JPja: "(filled, not shown)" });
});

test("a conversation's pages, a banana giver's name, and Clear all", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const made = withDialogueChanged(
    document,
    id,
    { kind: "conversation", language: "USen", lines: { TalkMessage: "Page one.\n\n\n\nPage two." } },
    { offer, gameDialogue: GAME },
  );
  assert.equal(dialogueOfId(made.document, id)?.kind, "conversation");
  assert.equal(dialogueOfId(made.document, id)?.lines[0]?.texts.USen, "Page one.\n\nPage two.");
  const banana = withDialogueChanged(
    made.document,
    id,
    { kind: "banana", language: "USen", lines: { BananaGiving: "Take it!" }, bananaName: "Golden peel" },
    { offer, gameDialogue: null },
  ).document;
  assert.deepEqual(
    [dialogueOfId(banana, id)?.kind, dialogueOfId(banana, id)?.bananaName?.USen, dialogueOfId(banana, id)?.lines[1]?.texts.USen],
    ["banana", "Golden peel", "Take it!"],
  );
  assert.throws(
    () => withDialogueChanged(banana, id, { language: "USen", bananaName: "x".repeat(36) }, { offer, gameDialogue: null }),
    /1 line\(s\) of at most 35/,
  );
  const cleared = withDialogueChanged(banana, id, { clear: true }, { offer, gameDialogue: null }).document;
  assert.deepEqual([dialogueOfId(cleared, id)?.lines.every((line) => Object.keys(line.texts).length === 0), dialogueOfId(cleared, id)?.bananaName], [true, {}]);
  // A character that talks in its own way starts as a new giver of a banana. Its texts are empty.
  const cranky = withDialogueChanged(document, id, { kind: "banana" }, {
    offer: dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"),
    gameDialogue: null,
  }).document;
  assert.deepEqual([dialogueOfId(cranky, id)?.kind, dialogueOfId(cranky, id)?.lines.length], ["banana", 3]);
  assert.throws(
    () => withDialogueChanged(document, id, { language: "USen", lines: {} }, {
      offer: dialogueOffer(npc("NpcCranky", "Cranky_Talk"), "sublayer"),
      gameDialogue: null,
    }),
    /choose kind banana first/,
  );
});

test("a game banana's name: from the game's, one line held to the language's length, Clear all", () => {
  const { document, id } = withNpc();
  const banana = oneElement({ unitName: "Bananamond" });
  assert.equal(nameKindOfAsset(banana), BANANA_NAME);
  assert.equal(nameKindOfAsset(oneElement({ unitName: "BananamondDummy" })), null);
  const game = { texts: { USen: "Up the Tree", JPja: "x" } };
  const named = withNameChanged(document, id, { language: "EUfr", name: "La banane de l'IA" }, BANANA_NAME, { kind: BANANA_NAME, gameName: game });
  const name = named.placements.find((placement) => placement.id === id)?.bananaName;
  assert.deepEqual(name?.texts, { USen: "Up the Tree", JPja: "x", EUfr: "La banane de l'IA" });
  assert.deepEqual(gameNameView(game), { USen: "Up the Tree", JPja: "(filled, not shown)" });
  assert.throws(
    () => withNameChanged(document, id, { language: "USen", name: "x".repeat(36) }, BANANA_NAME, { kind: BANANA_NAME, gameName: game }),
    /1 line\(s\) of at most 35/,
  );
  assert.throws(
    () => withNameChanged(document, id, { language: "USen", name: "Two\nlines" }, BANANA_NAME, { kind: BANANA_NAME, gameName: game }),
    /does not fit/,
  );
  assert.throws(() => withNameChanged(document, id, { name: "Gold" }, BANANA_NAME, { kind: BANANA_NAME, gameName: game }), /language must be one of/);
  assert.throws(
    () => withNameChanged(document, id, { language: "USen", name: "Gold" }, BANANA_NAME, { kind: null, gameName: game }),
    /has no such name: only a copy of a game banana/,
  );
  const cleared = withNameChanged(named, id, { clear: true }, BANANA_NAME, { kind: BANANA_NAME, gameName: null });
  assert.deepEqual(cleared.placements.find((placement) => placement.id === id)?.bananaName, { texts: {} });
});

test("a game checkpoint's name: kept apart from a banana's, one line of its own length, only for a checkpoint", () => {
  const { document, id } = withNpc();
  for (const unitName of ["CheckPoint", "CheckPointTmp"]) {
    assert.equal(nameKindOfAsset(oneElement({ unitName })), CHECKPOINT_NAME);
  }
  assert.equal(nameKindOfAsset(oneElement({ list: "AreaList", unitName: "CheckPoint" })), null);
  const game = { texts: { USen: "Center of the Divide" } };
  const named = withNameChanged(document, id, { language: "USen", name: "The Red Pier" }, CHECKPOINT_NAME, { kind: CHECKPOINT_NAME, gameName: game });
  const placement = named.placements.find((candidate) => candidate.id === id);
  assert.deepEqual([placement?.checkpointName, placement?.bananaName], [{ texts: { USen: "The Red Pier" } }, undefined]);
  assert.throws(
    () => withNameChanged(
      document,
      id,
      { language: "USen", name: "x".repeat(37) },
      CHECKPOINT_NAME,
      { kind: CHECKPOINT_NAME, gameName: game },
    ),
    /1 line\(s\) of at most 36/,
  );
  assert.throws(
    () => withNameChanged(document, id, { language: "USen", name: "Pier" }, CHECKPOINT_NAME, { kind: BANANA_NAME, gameName: game }),
    /only a copy of a game checkpoint/,
  );
  // Its texts are written in a file, translated somewhere else, then read again.
  const file = textsFileForAi(named, id, "USen").replace(/(==== CHECKPOINT [\s\S]*?>> EUfr[^\n]*\n)/, "$1Le quai rouge\n");
  const back = withTextsFileImported(named, id, file);
  assert.equal(back.changed, 1);
  assert.deepEqual(back.document.placements.find((candidate) => candidate.id === id)?.checkpointName, {
    texts: { USen: "The Red Pier", EUfr: "Le quai rouge" },
  });
});

test("the file of texts for the AI: the game's Japanese left empty, then filled and imported back", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const made = withDialogueChanged(document, id, { language: "EUfr", lines: { TalkBalloon: "Salut !" } }, { offer, gameDialogue: GAME }).document;
  const file = textsFileForAi(made, id, "EUfr");
  assert.match(file, /from the French \(France\) text \(EUfr\)/);
  const japanese = file.split("\n").findIndex((line) => line.startsWith(">> JPja"));
  // The file does not have the "x" of the game. The line after the mark belongs to the next language.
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
  const second = withPlacement(first.document, {
    assetKey: "Stage|1|point",
    label: "Le quai : arrivée",
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
  });
  const point = second.placements.at(-1)?.id ?? "";
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const talking = withDialogueChanged(second, first.id, { language: "USen", lines: { TalkBalloon: "Hello you" } }, { offer, gameDialogue: GAME }).document;
  const document = withNameChanged(
    talking,
    point,
    { language: "USen", name: "The Red Pier" },
    CHECKPOINT_NAME,
    { kind: CHECKPOINT_NAME, gameName: { texts: {} } },
  );
  // The file of the checkpoint has its name in the 17 languages, and nothing about another element.
  const file = textsFileForAi(document, point, "USen");
  assert.deepEqual([...readTextsFile(file).keys()], [point]);
  assert.equal(file.split("\n").filter((line) => line.startsWith(">> ")).length, GAME_LANGUAGES.length);
  assert.ok(!file.includes("Hello you") && !file.includes("NPC") && !file.includes("banana"));
  // The file of the character only has its own lines.
  const npcFile = textsFileForAi(document, first.id, "USen");
  assert.ok(npcFile.includes("Hello you") && !npcFile.includes("The Red Pier"));
  // The texts go back into their own element only, even from an old file that held several elements.
  const both =
    `${npcFile.replace("Hello you", "Changed").replace(/\n==== END[\s\S]*/, "\n")}${file.slice(file.indexOf("==== CHECKPOINT " + point)).replace(/(>> EUfr[^\n]*\n)/, "$1Le quai rouge\n")}`;
  const back = withTextsFileImported(document, point, both);
  assert.equal(back.changed, 1);
  assert.equal(dialogueOfId(back.document, first.id), dialogueOfId(document, first.id));
  assert.throws(() => withTextsFileImported(document, first.id, file), /not the one of Monkey/);
  // Each element has a file of its own. Its name is made of simple letters.
  assert.equal(textsFileName({ id: "p346", label: "Le quai : arrivée" }), "Le quai arrivee p346");
  assert.match(textsFileName({ id: "p9", label: "é".repeat(200) }), /^[\w .-]{1,80}$/);
});

test("Clear all on an NPC without its dialogue yet empties the game's lines too", () => {
  const { document, id } = withNpc();
  const offer = dialogueOffer(npc("NpcMonkey", "SimpleBalloon_Balloon"), "sublayer");
  const cleared = withDialogueChanged(
    document,
    id,
    { clear: true, language: "EUfr", lines: { TalkBalloon: "Salut !" } },
    { offer, gameDialogue: GAME },
  ).document;
  assert.deepEqual(dialogueOfId(cleared, id)?.lines[0]?.texts, { EUfr: "Salut !" });
});
