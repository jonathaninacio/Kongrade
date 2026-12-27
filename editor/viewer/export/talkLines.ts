/**
 * What a character of the mod says, as the patch writes it.
 */

import type { WrittenBalloon, WrittenLine, WrittenTalk } from "../../../core/bnzon/writtenOperations.ts";
import { DIALOGUE_LINES, isConversationLine, type LineKey } from "../texts/dialogue/dialogueLines.ts";
import type { NpcDialogue } from "../texts/dialogue/npcDialogue.ts";
import { filledTexts } from "../texts/languageTexts.ts";

/** The other balloons of a character that has two or three, by line, with the name that the patch gives them. */
const MORE_BALLOONS: readonly (readonly [LineKey, WrittenBalloon["key"]])[] = [
  ["TalkBalloon_SwitchLow", "SwitchLow"],
  ["TalkBalloon_SwitchHigh", "SwitchHigh"],
  ["TalkBalloon_BreakOn", "BreakOn"],
];

/** Everything a character says. Null when it has nothing to say: its first line has no text in any language. */
export function talkOf(dialogue: NpcDialogue): WrittenTalk | null {
  switch (dialogue.kind) {
    case "banana":
      return bananaTalk(dialogue);
    case "conversation":
    case "scene":
      return talkWithNext(dialogue, "TalkMessage", "TalkMessage_SwitchOn");
    case "balloon":
      return talkWithNext(dialogue, "TalkBalloon", "TalkBalloon_SwitchOn");
    case "balloon2":
    case "balloon3":
      return severalBalloons(dialogue);
  }
}

/** Whether the three lines of a character that gives a banana are written. The patcher needs all of them. */
export function hasBananaLines(dialogue: NpcDialogue): boolean {
  return DIALOGUE_LINES.banana.every((key) => lineOf(dialogue, key) !== null);
}

/** A line, and the one that takes its place once a switch is on. */
function talkWithNext(dialogue: NpcDialogue, first: LineKey, next: LineKey): WrittenTalk | null {
  const line = lineOf(dialogue, first);
  return line === null ? null : { ...line, afterSwitch: lineOf(dialogue, next) ?? undefined };
}

function severalBalloons(dialogue: NpcDialogue): WrittenTalk | null {
  const first = lineOf(dialogue, "TalkBalloon");
  if (first === null) {
    return null;
  }
  const more = MORE_BALLOONS.flatMap(([key, name]): WrittenBalloon[] => {
    const line = lineOf(dialogue, key);
    return line === null ? [] : [{ key: name, line: line.line, lines: line.lines }];
  });
  return { ...first, moreBalloons: more.length === 0 ? undefined : more };
}

/** A character that gives a banana: its offer, what it says as it gives the banana, then what it says afterwards. */
function bananaTalk(dialogue: NpcDialogue): WrittenTalk | null {
  const offer = lineOf(dialogue, "BananaOffer");
  const giving = lineOf(dialogue, "BananaGiving");
  const given = lineOf(dialogue, "BananaAlreadyGiven");
  if (offer === null || giving === null || given === null) {
    return null;
  }
  return { ...offer, afterSwitch: giving, thirdLine: { line: given.line, lines: given.lines }, givesBanana: true };
}

/** A line in the languages that have a text. The English one serves in the others. Null when it has no text at all. */
function lineOf(dialogue: NpcDialogue, key: LineKey): WrittenLine | null {
  const lines = filledTexts(dialogue.lines.find((line) => line.key === key)?.texts ?? {});
  const [first] = Object.values(lines);
  return first === undefined ? null : { talk: isConversationLine(key) ? "message" : undefined, line: lines["USen"] ?? first, lines };
}
