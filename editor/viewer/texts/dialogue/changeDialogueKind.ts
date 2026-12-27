/**
 * Makes a character talk in another way, and keeps what it says.
 */

import { textsFrom } from "../languageTexts.ts";
import { fitsShape } from "../textShape.ts";
import type { DialogueKind } from "./dialogueKinds.ts";
import { DIALOGUE_LINES, lineCondition, type LineKey, lineShape } from "./dialogueLines.ts";
import { type DialogueLine, dialogueOfKind, type NpcDialogue } from "./npcDialogue.ts";

/** The lines that have the same role in several kinds: the first one, and the one after a switch. */
const SAME_ROLES: readonly (readonly LineKey[])[] = [
  ["TalkBalloon", "TalkMessage", "BananaOffer"],
  ["TalkBalloon_SwitchOn", "TalkMessage_SwitchOn"],
];

/**
 * The dialogue in another kind. Each line takes the text of the line that has the same role. A text that is too long
 * for its new line is lost, and so is the name of a banana that is no longer given: `dropped` counts them.
 */
export function withDialogueKind(dialogue: NpcDialogue, kind: DialogueKind): { readonly dialogue: NpcDialogue; readonly dropped: number } {
  if (kind === dialogue.kind) {
    return { dialogue, dropped: 0 };
  }
  const moved = DIALOGUE_LINES[kind].map((key) => movedLine(lineWithRoleOf(dialogue, key), key));
  const lostNames = kind === "banana" ? 0 : filledCount(Object.values(dialogue.bananaName ?? {}));
  return {
    dialogue: dialogueOfKind(kind, moved.map(({ line }) => line)),
    dropped: moved.reduce((sum, { dropped }) => sum + dropped, lostNames),
  };
}

function lineWithRoleOf({ lines }: NpcDialogue, key: LineKey): DialogueLine | undefined {
  const role = SAME_ROLES.find((keys) => keys.includes(key)) ?? [];
  return lines.find((line) => line.key === key) ?? lines.find((line) => role.includes(line.key));
}

function movedLine(from: DialogueLine | undefined, key: LineKey): { readonly line: DialogueLine; readonly dropped: number } {
  const old = from?.texts ?? {};
  const texts = textsFrom((language) => {
    const text = old[language] ?? "";
    return text !== "" && fitsShape(text, language, lineShape(key)) ? text : undefined;
  });
  const keptSwitch = lineCondition(key) === "always" ? null : (from?.switch ?? null);
  return { line: { key, texts, switch: keptSwitch }, dropped: filledCount(Object.values(old)) - Object.keys(texts).length };
}

function filledCount(texts: readonly string[]): number {
  return texts.filter((text) => text !== "").length;
}
