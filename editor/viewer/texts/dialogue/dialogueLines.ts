/**
 * The lines of each kind of dialogue: when the character says them, and how long they can be.
 */

import {
  BALLOON_LINE_LENGTH,
  BALLOON_LINES_MAX,
  CONVERSATION_LINE_LENGTH,
  CONVERSATION_PAGE_LINES,
  CONVERSATION_PAGES_MAX,
} from "../../../../core/bnzon/balloonLength.ts";
import type { TextShape } from "../textShape.ts";
import type { DialogueKind } from "./dialogueKinds.ts";

/** A line has the name that the game gives to its text: "<Id of the character>_TalkBalloon", for example. */
export type LineKey =
  | "TalkBalloon"
  | "TalkBalloon_SwitchOn"
  | "TalkBalloon_SwitchLow"
  | "TalkBalloon_SwitchHigh"
  | "TalkBalloon_BreakOn"
  | "TalkMessage"
  | "TalkMessage_SwitchOn"
  | "BananaOffer"
  | "BananaGiving"
  | "BananaAlreadyGiven";

export const DIALOGUE_LINES: Readonly<Record<DialogueKind, readonly LineKey[]>> = {
  balloon: ["TalkBalloon", "TalkBalloon_SwitchOn"],
  balloon2: ["TalkBalloon", "TalkBalloon_SwitchLow", "TalkBalloon_SwitchHigh"],
  balloon3: ["TalkBalloon", "TalkBalloon_BreakOn", "TalkBalloon_SwitchOn"],
  conversation: ["TalkMessage", "TalkMessage_SwitchOn"],
  scene: ["TalkMessage", "TalkMessage_SwitchOn"],
  banana: ["BananaOffer", "BananaGiving", "BananaAlreadyGiven"],
};

/** When a character says a line. "switch": once a switch is on. "hit": once the player has hit the character. */
export type LineCondition = "always" | "switch" | "hit";

const LINE_CONDITIONS: Readonly<Record<LineKey, LineCondition>> = {
  TalkBalloon: "always",
  TalkBalloon_SwitchOn: "switch",
  TalkBalloon_SwitchLow: "switch",
  TalkBalloon_SwitchHigh: "switch",
  TalkBalloon_BreakOn: "hit",
  TalkMessage: "always",
  TalkMessage_SwitchOn: "switch",
  BananaOffer: "always",
  BananaGiving: "always",
  BananaAlreadyGiven: "always",
};

export const BALLOON_SHAPE: TextShape = { lines: BALLOON_LINES_MAX, length: BALLOON_LINE_LENGTH };
export const CONVERSATION_SHAPE: TextShape = { lines: CONVERSATION_PAGE_LINES, length: CONVERSATION_LINE_LENGTH, pages: CONVERSATION_PAGES_MAX };

export function lineCondition(key: LineKey): LineCondition {
  return LINE_CONDITIONS[key];
}

/** Whether a line is shown in pages, on the whole screen. The other lines are balloons. */
export function isConversationLine(key: LineKey): boolean {
  return !key.startsWith("TalkBalloon");
}

export function lineShape(key: LineKey): TextShape {
  return isConversationLine(key) ? CONVERSATION_SHAPE : BALLOON_SHAPE;
}

/** The two lines of a balloon. When the text has more, they all go in the second one. */
export function balloonLines(text: string): [string, string] {
  const [first = "", ...rest] = text.split("\n");
  return [first, rest.join(" ")];
}

export function balloonText(first: string, second: string): string {
  return [first, second].filter((line) => line !== "").join("\n");
}
