import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BALLOON_LINE_LENGTH,
  balloonLines,
  balloonText,
  dialogueOwner,
  fitsBalloon,
  dialogueKindOf,
  newDialogue,
  readDialogue,
  withLineSwitch,
  withLineText,
  withTextsImported,
  dialogueKindsFor,
  withDialogueKind,
  DIALOGUE_EVENT_FILES,
  canGiveBanana,
  withGivenBananaName,
  withoutTexts,
  lineCondition,
  isConversationLine,
  type NpcDialogue,
} from "../../editor/viewer/npcDialogue.ts";
import { cleanedText, clipLine, GAME_LANGUAGES, readTextsFile, textsFileExport, visibleLength } from "../../editor/viewer/gameTexts.ts";
import { BANANA_NAME, BANANA_NAME_LENGTH, isBananaUnit } from "../../editor/viewer/bananaName.ts";
import { CHECKPOINT_NAME } from "../../editor/viewer/checkpointName.ts";
import { gameNameOwner, newGameName, readGameName, withGameNameImported } from "../../editor/viewer/gameName.ts";
import { messageText } from "../../editor/viewer/npcTexts.ts";
import { msbtTextUnits } from "../../core/formats/msbt.ts";
import { newSublayer, readModDocument, withPlacement, withPlacementDialogue, withSwitch } from "../../editor/viewer/modDocument.ts";

const glacier = { name: "NewSwitchEventChange2Save", targetId: "1605a17c", targetLabel: "テスト用スイッチ1", targetUnit: "StageSwitchSave" };
const forest = { name: "NewSwitchEventChangeSave", targetId: "451b348f", targetLabel: "テスト用スイッチ2", targetUnit: "StageSwitchSave" };

/** An exported file with a text written under the marker line of a language, in the first NPC's line `key`. */
function fill(file: string, key: string, language: string, text: string): string {
  const lines = file.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`---- ${key} `));
  const at = lines.findIndex((line, index) => index > start && line.startsWith(`>> ${language} `));
  assert.ok(start >= 0 && at > start, `${key} ${language} in the file`);
  lines.splice(at + 1, 0, ...text.split("\n"));
  return lines.join("\n");
}

describe("NPC dialogues", () => {
  it("knows the simple balloon conversations only", () => {
    assert.equal(dialogueKindOf("SimpleBalloon_Balloon"), "balloon");
    assert.equal(dialogueKindOf("SimpleBalloon_2Balloon"), "balloon2");
    assert.equal(dialogueKindOf("SimpleBalloon_3Balloon"), "balloon3");
    assert.equal(dialogueKindOf("SimpleTalkChoice3"), null);
    assert.equal(dialogueKindOf(undefined), null);
  });

  it("starts from the game's lines and the saved switches the NPC listened to (Branch's villager)", () => {
    const dialogue = newDialogue(
      "balloon2",
      { USen: { TalkBalloon: "A big, flying dirt pile", TalkBalloon_SwitchLow: "Welcome back!", TalkBalloon_SwitchHigh: "Welcome back!" }, EUfr: { TalkBalloon: "Un gros tas" } },
      [forest, glacier, { name: "LinkAddDemoRegister", targetId: "b0b9", targetLabel: "demo", targetUnit: "DemoRegister" }],
    );
    assert.deepEqual(
      dialogue.lines.map((line) => line.key),
      ["TalkBalloon", "TalkBalloon_SwitchLow", "TalkBalloon_SwitchHigh"],
    );
    assert.deepEqual(dialogue.lines[0]?.texts, { USen: "A big, flying dirt pile", EUfr: "Un gros tas" });
    assert.equal(dialogue.lines[0]?.switch, null);
    // The first switch link changes the "Low" line, the second the "High" one.
    // Only the Id: the game's comment on the switch is not kept.
    assert.deepEqual(dialogue.lines[1]?.switch, { kind: "game", id: "451b348f" });
    assert.deepEqual(dialogue.lines[2]?.switch, { kind: "game", id: "1605a17c" });
  });

  it("leaves out a map's own switch (it means nothing in a mod)", () => {
    const dialogue = newDialogue("balloon", {}, [{ name: "NewSwitchEventChange", targetId: "x", targetLabel: "local", targetUnit: "StageSwitch" }]);
    assert.equal(dialogue.lines[1]?.switch, null);
  });

  it("changes a line's text in one language, and its switch", () => {
    let dialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []);
    dialogue = withLineText(dialogue, "TalkBalloon", "EUfr", "Salut");
    dialogue = withLineSwitch(dialogue, "TalkBalloon_SwitchOn", { kind: "mod", id: "s1" });
    assert.deepEqual(dialogue.lines[0]?.texts, { USen: "Hi", EUfr: "Salut" });
    assert.deepEqual(dialogue.lines[1]?.switch, { kind: "mod", id: "s1" });
    // An empty text removes it.
    assert.deepEqual(withLineText(dialogue, "TalkBalloon", "USen", "").lines[0]?.texts, { EUfr: "Salut" });
  });

  it("an imported file of texts only brings texts: a code the game does not have is left out, hidden characters are taken out", () => {
    const dialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hi!" } }, []);
    const file = textsFileExport(dialogueOwner("p1", "Zebra", dialogue), "USen");
    const importing = (text: string): ReturnType<typeof withTextsImported> => withTextsImported(dialogue, readTextsFile(fill(file, "TalkBalloon", "EUfr", text)).get("p1"));
    for (const text of ["Salut [[999.7:ffffffff]]", "Salut [[10.0:00ff0041]]", "Salut [[/0.3]]", "Salut [[toi]]"]) {
      const { dialogue: after, changed, refused } = importing(text);
      assert.deepEqual([after.lines[0]?.texts, changed, refused], [{ USen: "Hi!" }, 0, 1], text);
    }
    assert.equal(importing("Sa\u202elut\u0007 \u{e0041}toi").dialogue.lines[0]?.texts.EUfr, "Salut toi");
    assert.equal(importing('<img src=x onerror="alert(1)">').dialogue.lines[0]?.texts.EUfr, '<Img src=x onerror="alert(1)">', "a text stays a text (its first letter made a capital, as every import)");
    const started = performance.now();
    assert.deepEqual(readTextsFile(fill(file, "TalkBalloon", "EUfr", "[".repeat(5_000_000))).get("p1")?.get("TalkBalloon"), { USen: "Hi!" });
    assert.ok(performance.now() - started < 5000);
  });

  it("exports a text file (every language, the missing ones empty) and imports the filled texts back, switches untouched", () => {
    const dialogue = withLineSwitch(newDialogue("balloon", { USen: { TalkBalloon: "Hi[[0.3:0001]]!\nBye" } }, []), "TalkBalloon_SwitchOn", { kind: "mod", id: "s1" });
    const file = textsFileExport(dialogueOwner("p1", "Zebra", dialogue), "USen");
    assert.ok(file.startsWith("BNZ TEXTS"));
    assert.ok(file.includes("\n==== NPC p1 ==== Zebra\n"));
    assert.ok(file.includes("\n>> USen · English (America) · at most 2 lines of"));
    assert.equal(file.split("\n").filter((line) => line.startsWith(">> ")).length, 2 * GAME_LANGUAGES.length);
    // Read back as it is: the filled text only, its two lines kept.
    assert.deepEqual(readTextsFile(file).get("p1")?.get("TalkBalloon"), { USen: "Hi[[0.3:0001]]!\nBye" });
    // Filled elsewhere, then read back.
    const result = withTextsImported(dialogue, readTextsFile(fill(file, "TalkBalloon", "EUfr", "Salut[[0.3:0001]] !\nAu revoir")).get("p1"));
    assert.equal(result.changed, 1);
    assert.equal(result.dialogue.lines[0]?.texts.EUfr, "Salut[[0.3:0001]] !\nAu revoir");
    assert.deepEqual(result.dialogue.lines[1]?.switch, { kind: "mod", id: "s1" });
    assert.throws(() => readTextsFile("Some notes, no dialogue."), /not a file of texts/);
  });

  it("reads a text file of dialogues whatever is done to its guide, and to what surrounds the marker lines", () => {
    const dialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []);
    const filled = fill(textsFileExport(dialogueOwner("p1", "Zebra", dialogue), "USen"), "TalkBalloon", "EUfr", "Salut");
    const wanted = readTextsFile(filled);
    assert.equal(wanted.get("p1")?.get("TalkBalloon")?.EUfr, "Salut");
    // The guide deleted, or rewritten by someone.
    const withoutGuide = filled.slice(filled.indexOf("==== NPC p1"));
    assert.deepEqual(readTextsFile(withoutGuide), wanted);
    assert.deepEqual(readTextsFile(`Translated for you!\n\n${withoutGuide}`), wanted);
    // Windows line ends, a byte order mark, a chat's code fences, blank lines, spaces at the ends, notes after the end.
    const spaced = withoutGuide.replace(">> EUfr · French (France)", ">>EUfr").replace("\nSalut\n", "\n\n  Salut  \n\n");
    const handled = `﻿\`\`\`text\n${spaced}\n\`\`\`\nHope this helps.`;
    assert.deepEqual(readTextsFile(handled.replace(/\n/g, "\r\n")), wanted);
    // A language code in other letter case is still that language; an unknown one is left out.
    assert.equal(readTextsFile(withoutGuide.replace(">> EUfr", ">> eufr")).get("p1")?.get("TalkBalloon")?.EUfr, "Salut");
    assert.equal(readTextsFile(withoutGuide.replace(">> EUfr", ">> XXyy")).get("p1")?.get("TalkBalloon")?.EUfr, undefined);
  });

  it("cleans an imported text: spaces, empty lines, a capital at the start of each sentence", () => {
    assert.equal(cleanedText("  hello   there  "), "Hello there");
    assert.equal(cleanedText("\n  salut\t !  \n\n"), "Salut !");
    // A second line is not a sentence of its own: a capital only after a sentence's end.
    assert.equal(cleanedText("hi there,\nnice day"), "Hi there,\nnice day");
    assert.equal(cleanedText("hi there.\nnice day"), "Hi there.\nNice day");
    assert.equal(cleanedText("wow! really? yes.  ok"), "Wow! Really? Yes. Ok");
    // An ellipsis does not end a sentence; a decimal point has no space after it.
    assert.equal(cleanedText("well... maybe… later"), "Well... maybe… later");
    assert.equal(cleanedText("it's 3.5 metres"), "It's 3.5 metres");
    // Tokens kept and skipped, opening marks skipped, nothing lowered, languages without capitals untouched.
    assert.equal(cleanedText("[[1.4:cd0a]]oh no. [[0.3:0001]]the [[1.4:cd14]]Banana"), "[[1.4:cd0a]]Oh no. [[0.3:0001]]The [[1.4:cd14]]Banana");
    assert.equal(cleanedText("¡hola! «bonjour»"), "¡Hola! «Bonjour»");
    assert.equal(cleanedText("das ist ein Haus"), "Das ist ein Haus");
    assert.equal(cleanedText("こんにちは。  元気？"), "こんにちは。 元気？");
    assert.equal(cleanedText("ßtraße"), "ßtraße");
  });

  it("cleans the texts it imports", () => {
    const dialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []);
    const file = fill(textsFileExport(dialogueOwner("p1", "Zebra", dialogue), "USen"), "TalkBalloon", "EUfr", "  salut   toi.  \n ça va ?");
    assert.equal(readTextsFile(file).get("p1")?.get("TalkBalloon")?.EUfr, "Salut toi.\nÇa va ?");
  });

  it("reads no JSON file of dialogues (the format before 2026-12-04)", () => {
    const json = { format: "bnz-dialogs", version: 1, npcs: [{ id: "p1", lines: [{ key: "TalkBalloon", texts: { USen: "Hi" } }] }] };
    assert.throws(() => readTextsFile(JSON.stringify(json, null, 2)), /not a file of texts/);
  });

  it("holds a balloon to 2 lines of its language's length, the tokens not counted", () => {
    assert.equal(visibleLength("Hi[[0.3:0001]]![[0.3:ffff]]"), 3);
    assert.equal(visibleLength("♪ 𝄞"), 3);
    assert.equal(clipLine("ab[[1.4:cd0a]]cd[[1.4:cd14]]ef", 3), "ab[[1.4:cd0a]]c[[1.4:cd14]]");
    assert.deepEqual(balloonLines("one\ntwo\nthree"), ["one", "two three"]);
    assert.deepEqual(balloonLines("one"), ["one", ""]);
    assert.equal(balloonText("one", "two"), "one\ntwo");
    assert.equal(balloonText("", "two"), "two");
    assert.equal(balloonText("one", ""), "one");
    const longest = "x".repeat(BALLOON_LINE_LENGTH.USen);
    assert.ok(fitsBalloon(`${longest}[[0.3:0001]]\n${longest}`, "USen"));
    assert.ok(!fitsBalloon(`${longest}x`, "USen"));
    assert.ok(!fitsBalloon("a\nb\nc", "USen"));
    assert.ok(!fitsBalloon(longest, "JPja"));
  });

  it("writes the balloon's rules into the exported file and leaves out imported texts that break them", () => {
    const dialogue = newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []);
    let file = textsFileExport(dialogueOwner("p1", "Zebra", dialogue), "USen");
    for (const language of GAME_LANGUAGES) {
      assert.ok(file.includes(`>> ${language} · `) && file.includes(`at most 2 lines of ${BALLOON_LINE_LENGTH[language]} characters`));
    }
    assert.match(file, /WHAT TO DO\nTranslate/);
    file = fill(file, "TalkBalloon", "EUfr", "Salut !");
    file = fill(file, "TalkBalloon", "EUde", "x".repeat(BALLOON_LINE_LENGTH.EUde + 1));
    file = fill(file, "TalkBalloon", "EUit", "a\nb\nc");
    const result = withTextsImported(dialogue, readTextsFile(file).get("p1"));
    assert.equal(result.changed, 1);
    assert.equal(result.refused, 2);
    assert.equal(result.dialogue.lines[0]?.texts.EUde, undefined);
  });

  it("reads a dialogue back from a session, with its lines in order", () => {
    const dialogue = newDialogue("balloon3", { USen: { TalkBalloon_BreakOn: "Ouch" } }, [glacier]);
    assert.deepEqual(readDialogue(JSON.parse(JSON.stringify(dialogue)), "d"), dialogue);
    assert.throws(() => readDialogue({ kind: "choice", lines: [] }, "d"), /d\.kind/);
  });

  it("keeps the game's control codes as tokens", () => {
    // "A " + a pause (group 1, type 4) + a colour (group 0, type 3) + "dirt" + the first colour again.
    const units = new Uint16Array([0x41, 0x20, 0x0e, 1, 4, 2, 0xcd0a, 0x0e, 0, 3, 2, 1, 0x64, 0x69, 0x72, 0x74, 0x0e, 0, 3, 2, 0xffff, 0x0a, 0x21, 0]);
    assert.equal(messageText(units), "A [[1.4:cd0a]][[0.3:0001]]dirt[[0.3:ffff]]\n!");
    // Written back by the patcher as the same control codes, not as text.
    assert.deepEqual([...msbtTextUnits("A [[1.4:cd0a]][[0.3:0001]]dirt[[0.3:ffff]]\n!")], [...units.subarray(0, units.length - 1)]);
  });
});

describe("banana names", () => {
  it("starts from the game's names, goes in a file of texts of its own, and comes back, one line of its length", () => {
    const name = newGameName(BANANA_NAME, { USen: { Bananamond: "Up the tower" }, EUfr: { Bananamond: "En haut de la tour" } });
    assert.deepEqual(name.texts, { USen: "Up the tower", EUfr: "En haut de la tour" });
    let file = textsFileExport(gameNameOwner(BANANA_NAME, "p2", "Banana", name), "USen");
    assert.ok(file.includes("\n==== BANANA p2 ==== Banana\n"));
    assert.ok(file.includes(`>> EUde · German · at most 1 line of ${BANANA_NAME_LENGTH.EUde} characters`));
    file = fill(file.slice(file.indexOf("==== BANANA")), "Bananamond", "EUde", "Oben auf dem Turm");
    file = fill(file, "Bananamond", "EUit", "x".repeat(BANANA_NAME_LENGTH.EUit + 1));
    const imported = readTextsFile(file);
    const result = withGameNameImported(BANANA_NAME, name, imported.get("p2"));
    assert.equal(result.changed, 1);
    assert.equal(result.refused, 1);
    assert.equal(result.name.texts.EUde, "Oben auf dem Turm");
    assert.deepEqual(readGameName(JSON.parse(JSON.stringify(result.name)), "n"), result.name);
  });

  it("a checkpoint's name is the game's whichever kind of checkpoint it is, and has its own marker in the file", () => {
    const name = newGameName(CHECKPOINT_NAME, { USen: { CheckPoint: "The Pier" }, EUfr: { CheckPointTmp: "Le quai" } });
    assert.deepEqual(name.texts, { USen: "The Pier", EUfr: "Le quai" });
    const file = textsFileExport(gameNameOwner(CHECKPOINT_NAME, "c1", "CheckPoint", name), "USen");
    assert.ok(file.includes("\n==== CHECKPOINT c1 ==== CheckPoint\n"));
    assert.deepEqual(readTextsFile(file).get("c1")?.get("CheckPoint")?.EUfr, "Le quai");
  });
});

describe("a mod's switches and NPC dialogues", () => {
  it("names its own switches and keeps NPC dialogues in its copies", () => {
    const first = withSwitch(newSublayer(), "  Door opened  ");
    const second = withSwitch(first.document, "");
    assert.deepEqual(second.document.switches, [
      { id: "s1", name: "Door opened", saved: true },
      { id: "s2", name: "s2", saved: true },
    ]);
    const placed = withPlacement(second.document, { assetKey: "k", label: "Zebra", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const document = withPlacementDialogue(placed, "p1", newDialogue("balloon", { USen: { TalkBalloon: "Hi" } }, []));
    assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(document)), "document"), document);
  });

  it("reads a document saved before mods had switches as having none", () => {
    const { switches: _left, ...old } = newSublayer();
    assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(old)), "document").switches, []);
  });
});

describe("collectable bananas", () => it("are the collection's bananas only, not scenery ones nor chips", () => {
  for (const unit of ["Bananamond", "BananamondBoss", "BananamondSub", "BananamondSubHang"]) {
    assert.equal(isBananaUnit(unit), true, unit);
  }
  for (const unit of ["BananamondDummy", "BananamondMainDummy", "BananamondChip", "BananamondChipRandomPut", "Bananamond__AttackableArea", "BananamondSubTutorialEmerush"]) {
    assert.equal(isBananaUnit(unit), false, unit);
  }
}));


describe("the Type of a dialogue: balloons or a conversation", () => {
  it("any talking NPC may have one balloon or a conversation; two or three balloons only its own", () => {
    assert.deepEqual(dialogueKindsFor("balloon"), ["balloon", "conversation"]);
    assert.deepEqual(dialogueKindsFor("balloon2"), ["balloon2", "balloon", "conversation"]);
    assert.deepEqual(dialogueKindsFor("conversation"), ["conversation", "balloon"]);
    assert.equal(dialogueKindOf("SimpleLookCameraTalk_LookCameraTalk"), "conversation");
    assert.equal(DIALOGUE_EVENT_FILES.conversation, "SimpleLookCameraTalk_LookCameraTalk");
  });

  it("a balloon NPC made a conversation keeps its lines in the same places, and back; a page too long for a balloon is left out", () => {
    const balloon: NpcDialogue = {
      kind: "balloon",
      lines: [
        { key: "TalkBalloon", texts: { USen: "Hi there.", EUfr: "Salut." }, switch: null },
        { key: "TalkBalloon_SwitchOn", texts: { USen: "Thanks!" }, switch: { kind: "mod", id: "s1" } },
      ],
    };
    const talk = withDialogueKind(balloon, "conversation");
    assert.equal(talk.dropped, 0);
    assert.deepEqual(talk.dialogue, {
      kind: "conversation",
      lines: [
        { key: "TalkMessage", texts: { USen: "Hi there.", EUfr: "Salut." }, switch: null },
        { key: "TalkMessage_SwitchOn", texts: { USen: "Thanks!" }, switch: { kind: "mod", id: "s1" } },
      ],
    });
    const longer = withLineText(talk.dialogue, "TalkMessage", "USen", "Page one.\n\nPage two.");
    const back = withDialogueKind(longer, "balloon");
    assert.equal(back.dropped, 1, "two pages do not fit a balloon");
    assert.deepEqual(back.dialogue.lines[0]?.texts, { EUfr: "Salut." });
    assert.equal(withDialogueKind(balloon, "balloon").dialogue, balloon);
    // Two balloons: the first line kept, the others empty.
    const two = withDialogueKind(balloon, "balloon2").dialogue;
    assert.deepEqual(two.lines.map((line) => [line.key, line.texts]), [["TalkBalloon", { USen: "Hi there.", EUfr: "Salut." }], ["TalkBalloon_SwitchLow", {}], ["TalkBalloon_SwitchHigh", {}]]);
  });

  it("a conversation's pages: read from the game's page code, written to the file of texts as [[0.4]] lines and read back", () => {
    const game = newDialogue("conversation", { USen: { TalkMessage: "Hello.[[0.4]]Bye." } }, []);
    assert.equal(game.lines[0]?.texts.USen, "Hello.\n\nBye.");
    const owner = dialogueOwner("n1", "Monkey", game);
    const file = textsFileExport(owner, "USen");
    assert.match(file, /at most 6 pages of 3 lines of 44 characters/);
    assert.match(file, /Hello\.\n\[\[0\.4\]\]\nBye\./);
    const read = withTextsImported(withLineText(game, "TalkMessage", "USen", ""), readTextsFile(file).get("n1"));
    assert.equal(read.dialogue.lines[0]?.texts.USen, "Hello.\n\nBye.");
    assert.equal(readDialogue(JSON.parse(JSON.stringify(game)), "d").kind, "conversation");
  });
});

describe("the Type \"Gives a banana\"", () => {
  const conversation: NpcDialogue = {
    kind: "conversation",
    lines: [
      { key: "TalkMessage", texts: { USen: "Hello.", EUfr: "Salut." }, switch: null },
      { key: "TalkMessage_SwitchOn", texts: { USen: "Thanks!" }, switch: { kind: "mod", id: "s1" } },
    ],
  };

  it("is offered when asked (an NPC that can give one, in a sublayer), never to Grumpy", () => {
    assert.deepEqual(dialogueKindsFor("balloon", true), ["balloon", "conversation", "banana"]);
    assert.deepEqual(dialogueKindsFor("conversation", true), ["conversation", "balloon", "banana"]);
    assert.deepEqual(dialogueKindsFor("balloon"), ["balloon", "conversation"]);
    assert.equal(canGiveBanana("Npc2AnimalTalkerZebra", "Npc2AnimalTalkerZebra"), true);
    assert.equal(canGiveBanana("Npc2KongTalkerCrankyKong", "Npc2KongTalkerCrankyKong"), true);
    assert.equal(canGiveBanana("Npc2KongConstructionBossKongSound", "Npc2KongConstructionBossKongSound"), false);
    assert.equal(canGiveBanana("Npc2KongConstructionBossKong", "Npc2KongConstructionBossKong"), false);
    // The Grumpy that talks is not the building-site one: the game gives it balloons and a banana.
    assert.equal(canGiveBanana("Npc2KongTalkerBossKong", "Npc2KongTalkerBossKong"), true);
    assert.equal(DIALOGUE_EVENT_FILES.banana, null, "the patcher makes its own");
  });

  it("three conversation lines, no switch; a conversation made a banana giver keeps its first line as the offer, and back", () => {
    const made = withDialogueKind(conversation, "banana");
    assert.equal(made.dropped, 0);
    assert.deepEqual(made.dialogue, {
      kind: "banana",
      bananaName: {},
      lines: [
        { key: "BananaOffer", texts: { USen: "Hello.", EUfr: "Salut." }, switch: null },
        { key: "BananaGiving", texts: {}, switch: null },
        { key: "BananaAlreadyGiven", texts: {}, switch: null },
      ],
    });
    assert.ok(made.dialogue.lines.every((line) => isConversationLine(line.key) && lineCondition(line.key) === "always"));
    // From balloons too: the first balloon is the offer.
    const balloon: NpcDialogue = { kind: "balloon", lines: [{ key: "TalkBalloon", texts: { USen: "Hi." }, switch: null }, { key: "TalkBalloon_SwitchOn", texts: {}, switch: null }] };
    assert.deepEqual(withDialogueKind(balloon, "banana").dialogue.lines[0]?.texts, { USen: "Hi." });
    // Back to a conversation: the offer is its first line; the banana's names are gone, counted.
    const named = withGivenBananaName(withGivenBananaName(made.dialogue, "USen", "Golden one"), "EUfr", "La doree");
    assert.deepEqual(named.bananaName, { USen: "Golden one", EUfr: "La doree" });
    const back = withDialogueKind(named, "conversation");
    assert.equal(back.dropped, 2);
    assert.deepEqual(back.dialogue, {
      kind: "conversation",
      lines: [
        { key: "TalkMessage", texts: { USen: "Hello.", EUfr: "Salut." }, switch: null },
        { key: "TalkMessage_SwitchOn", texts: {}, switch: null },
      ],
    });
    // "Clear all texts" empties its banana's names too.
    assert.deepEqual(withoutTexts(named).bananaName, {});
  });

  it("its lines and its banana's name go to the file of texts and come back; saved and read back", () => {
    let giver = withDialogueKind(conversation, "banana").dialogue;
    giver = withLineText(giver, "BananaGiving", "USen", "Here it is!");
    giver = withGivenBananaName(giver, "USen", "Golden one");
    const file = textsFileExport(dialogueOwner("n1", "Zebra", giver), "USen");
    assert.match(file, /---- BananaOffer /);
    assert.match(file, /---- BananaName /);
    const imported = withTextsImported(withoutTexts(giver), readTextsFile(file).get("n1"));
    assert.deepEqual(imported.dialogue.bananaName, { USen: "Golden one" });
    assert.equal(imported.dialogue.lines[1]?.texts.USen, "Here it is!");
    const read = readDialogue(JSON.parse(JSON.stringify(giver)), "d");
    assert.deepEqual(read, giver);
    const document = withPlacement(newSublayer(), { assetKey: "npc", label: "Zebra", position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1], dialogue: giver });
    assert.deepEqual(readModDocument(JSON.parse(JSON.stringify(document)), "document"), document);
    assert.throws(() => readDialogue({ kind: "gift", lines: [] }, "d"), /d\.kind must be one of balloon, .*, conversation, scene, banana/);
  });
});
