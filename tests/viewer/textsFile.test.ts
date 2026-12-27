/**
 * The file of texts: what the editor writes, and what it reads back from a person or an AI.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { BALLOON_LINE_LENGTH } from "../../core/bnzon/balloonLength.ts";
import { GAME_LANGUAGES } from "../../core/bnzon/gameLanguages.ts";
import { msbtTextUnits } from "../../core/formats/texts/addMsbtMessage.ts";
import { writtenMessage } from "../../core/formats/texts/msbtMessages.ts";
import { cleanedText } from "../../editor/viewer/texts/cleanedText.ts";
import { dialogueOwner, withTextsImported } from "../../editor/viewer/texts/dialogue/dialogueInTextsFile.ts";
import { newDialogue, type NpcDialogue, withLineText } from "../../editor/viewer/texts/dialogue/npcDialogue.ts";
import { readTextsFile } from "../../editor/viewer/texts/textsFile/readTextsFile.ts";
import { textsFileExport } from "../../editor/viewer/texts/textsFile/textsFileExport.ts";
import { clipLine, visibleLength } from "../../editor/viewer/texts/textShape.ts";
import { filledTextsFile } from "../support/filledTextsFile.ts";

const ID = "p1";

function balloonSaying(text: string): NpcDialogue {
  return newDialogue("balloon", { USen: { TalkBalloon: text } }, []);
}

function exported(dialogue: NpcDialogue): string {
  return textsFileExport(dialogueOwner(ID, "Zebra", dialogue), "USen");
}

function importedFrom(dialogue: NpcDialogue, file: string): ReturnType<typeof withTextsImported> {
  return withTextsImported(dialogue, readTextsFile(file).get(ID));
}

test("the file has every language, and a filled text comes back", () => {
  const dialogue = balloonSaying("Hi[[0.3:0001]]!\nBye");
  const file = exported(dialogue);
  assert.ok(file.startsWith("BNZ TEXTS"));
  assert.ok(file.includes("\n==== NPC p1 ==== Zebra\n"));
  assert.equal(file.split("\n").filter((line) => line.startsWith(">> ")).length, dialogue.lines.length * GAME_LANGUAGES.length);
  assert.deepEqual(readTextsFile(file).get(ID)?.get("TalkBalloon"), { USen: "Hi[[0.3:0001]]!\nBye" });

  const { dialogue: after, changed } = importedFrom(dialogue, filledTextsFile(file, "TalkBalloon", "EUfr", "Salut[[0.3:0001]] !\nAu revoir"));
  assert.equal(changed, 1);
  assert.equal(after.lines[0]?.texts.EUfr, "Salut[[0.3:0001]] !\nAu revoir");
});

test("the file says how long a text can be, and a longer one is refused", () => {
  const dialogue = balloonSaying("Hi");
  const file = exported(dialogue);
  for (const language of GAME_LANGUAGES) {
    assert.ok(file.includes(`>> ${language} · `) && file.includes(`at most 2 lines of ${BALLOON_LINE_LENGTH[language]} characters`), language);
  }
  const translations = { EUfr: "Salut !", EUde: "x".repeat(BALLOON_LINE_LENGTH.EUde + 1), EUit: "a\nb\nc" };
  const filled = Object.entries(translations).reduce((text, [language, line]) => filledTextsFile(text, "TalkBalloon", language, line), file);
  const { dialogue: after, changed, refused } = importedFrom(dialogue, filled);
  assert.deepEqual([changed, refused], [1, 2]);
  assert.equal(after.lines[0]?.texts.EUde, undefined);
});

test("only the marker lines count, whatever is around them", () => {
  const filled = filledTextsFile(exported(balloonSaying("Hi")), "TalkBalloon", "EUfr", "Salut");
  const wanted = readTextsFile(filled);
  assert.equal(wanted.get(ID)?.get("TalkBalloon")?.EUfr, "Salut");

  const withoutGuide = filled.slice(filled.indexOf("==== NPC p1"));
  assert.deepEqual(readTextsFile(withoutGuide), wanted);
  assert.deepEqual(readTextsFile(`Translated for you!\n\n${withoutGuide}`), wanted);

  const spaced = withoutGuide.replace(">> EUfr · French (France)", ">>EUfr").replace("\nSalut\n", "\n\n  Salut  \n\n");
  const fromChat = `\uFEFF\`\`\`text\n${spaced}\n\`\`\`\nHope this helps.`;
  assert.deepEqual(readTextsFile(fromChat.replaceAll("\n", "\r\n")), wanted, "a chat's words, Windows line ends and more spaces");

  const frenchWith = (code: string): string | undefined => readTextsFile(withoutGuide.replace(">> EUfr", `>> ${code}`)).get(ID)?.get("TalkBalloon")?.EUfr;
  assert.equal(frenchWith("eufr"), "Salut", "small letters");
  assert.equal(frenchWith("XXyy"), undefined, "an unknown language");
});

test("a file without a marker line is refused", () => {
  assert.throws(() => readTextsFile("Some notes, no dialogue."), /not a file of texts/);
  assert.throws(() => readTextsFile(JSON.stringify({ format: "bnz-dialogs", npcs: [{ id: ID, lines: [] }] }, null, 2)), /not a file of texts/);
});

test("a text with a code that the game does not have is refused, and the hidden characters go away", () => {
  const dialogue = balloonSaying("Hi!");
  const file = exported(dialogue);
  const importing = (text: string): ReturnType<typeof withTextsImported> => importedFrom(dialogue, filledTextsFile(file, "TalkBalloon", "EUfr", text));
  for (const text of ["Salut [[999.7:ffffffff]]", "Salut [[10.0:00ff0041]]", "Salut [[/0.3]]", "Salut [[toi]]"]) {
    const { dialogue: after, changed, refused } = importing(text);
    assert.deepEqual([after.lines[0]?.texts, changed, refused], [{ USen: "Hi!" }, 0, 1], text);
  }
  assert.equal(importing("Sa\u202elut\u0007 \u{e0041}toi").dialogue.lines[0]?.texts.EUfr, "Salut toi");
  assert.equal(importing('<img src=x onerror="alert(1)">').dialogue.lines[0]?.texts.EUfr, '<Img src=x onerror="alert(1)">', "a text stays a text");
});

test("a file full of brackets is read quickly", () => {
  const file = filledTextsFile(exported(balloonSaying("Hi!")), "TalkBalloon", "EUfr", "[".repeat(5_000_000));
  const start = performance.now();
  assert.deepEqual(readTextsFile(file).get(ID)?.get("TalkBalloon"), { USen: "Hi!" });
  assert.ok(performance.now() - start < 5000);
});

test("an imported text is cleaned", () => {
  const cases: readonly (readonly [text: string, cleaned: string])[] = [
    ["  hello   there  ", "Hello there"],
    ["\n  salut\t !  \n\n", "Salut !"],
    // A second line is not always a new sentence.
    ["hi there,\nnice day", "Hi there,\nnice day"],
    ["hi there.\nnice day", "Hi there.\nNice day"],
    ["wow! really? yes.  ok", "Wow! Really? Yes. Ok"],
    // A pause and a decimal point do not end a sentence.
    ["well... maybe… later", "Well... maybe… later"],
    ["it's 3.5 metres", "It's 3.5 metres"],
    ["[[1.4:cd0a]]oh no. [[0.3:0001]]the [[1.4:cd14]]Banana", "[[1.4:cd0a]]Oh no. [[0.3:0001]]The [[1.4:cd14]]Banana"],
    ["¡hola! «bonjour»", "¡Hola! «Bonjour»"],
    ["das ist ein Haus", "Das ist ein Haus"],
    ["ßtraße", "ßtraße"],
  ];
  for (const [text, cleaned] of cases) {
    assert.equal(cleanedText(text), cleaned);
  }
  const file = filledTextsFile(exported(balloonSaying("Hi")), "TalkBalloon", "EUfr", "  salut   toi.  \n ça va ?");
  assert.equal(readTextsFile(file).get(ID)?.get("TalkBalloon")?.EUfr, "Salut toi.\nÇa va ?");
});

test("the codes of a text are not counted, and they stay when the line is cut", () => {
  assert.equal(visibleLength("Hi[[0.3:0001]]![[0.3:ffff]]"), 3);
  assert.equal(visibleLength("♪ 𝄞"), 3);
  assert.equal(clipLine("ab[[1.4:cd0a]]cd[[1.4:cd14]]ef", 3), "ab[[1.4:cd0a]]c[[1.4:cd14]]");
});

test("the pages of a conversation are codes in the game and in the file, and empty lines in the editor", () => {
  const conversation = newDialogue("conversation", { USen: { TalkMessage: "Hello.[[0.4]]Bye." } }, []);
  assert.equal(conversation.lines[0]?.texts.USen, "Hello.\n\nBye.");
  const file = exported(conversation);
  assert.match(file, /at most 6 pages of 3 lines of 44 characters/);
  assert.match(file, /Hello\.\n\[\[0\.4\]\]\nBye\./);
  const { dialogue } = importedFrom(withLineText(conversation, "TalkMessage", "USen", ""), file);
  assert.equal(dialogue.lines[0]?.texts.USen, "Hello.\n\nBye.");
});

test("the codes of the game are kept as they are", () => {
  // "A ", a pause, a colour, "dirt", the first colour again, a line break, "!".
  const units = new Uint16Array([0x41, 0x20, 0x0e, 1, 4, 2, 0xcd0a, 0x0e, 0, 3, 2, 1, 0x64, 0x69, 0x72, 0x74, 0x0e, 0, 3, 2, 0xffff, 0x0a, 0x21]);
  const text = writtenMessage(units);
  assert.equal(text, "A [[1.4:cd0a]][[0.3:0001]]dirt[[0.3:ffff]]\n!");
  assert.deepEqual([...msbtTextUnits(text)], [...units]);
});
