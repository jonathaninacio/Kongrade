/**
 * Reads what a character says, and checks that the game can show it: in a balloon, or in the pages of a conversation.
 */

import type { JsonObject } from "../../formats/json.ts";
import { requireOneOf } from "../../formats/readJson.ts";
import { withoutTextCodes } from "../../formats/texts/textCodes.ts";
import { BALLOON_LINE_LENGTH, BALLOON_LINES_MAX, CONVERSATION_LINE_LENGTH, CONVERSATION_PAGE_LINES, CONVERSATION_PAGES_MAX } from "../balloonLength.ts";
import { type NpcLine, TALK_KINDS, type TalkKind } from "../characterTypes.ts";
import type { GameLanguage } from "../gameLanguages.ts";
import { ifGiven, requireText } from "./readField.ts";
import { checkTextCodes, readTextsByLanguage } from "./readShownName.ts";

/** The language whose limits a text follows when the patch does not say its language. */
const USUAL_LANGUAGE: GameLanguage = "USen";
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;
const MESSAGE_LABEL_PATTERN = /_TalkMessage$/;

/** What a character says: the fields "line", "lines", "talk" and "messageModel" of `object`. */
export function readNpcLine(object: JsonObject, where: string): NpcLine {
  const talk = object["talk"] === undefined ? "balloon" : requireOneOf(TALK_KINDS, object["talk"], `${where}.talk`);
  return { ...readSpokenText(object, where, talk), talk, messageModel: readMessageModel(object, where, talk) };
}

/** The fields "line" and "lines" of `object`. */
export function readSpokenText(object: JsonObject, where: string, talk: TalkKind): Pick<NpcLine, "line" | "lines"> {
  const line = requireText(object, "line", where);
  checkSpokenText(line, `${where}.line`, talk, USUAL_LANGUAGE);
  const lines = ifGiven(object, "lines", (texts) =>
    readTextsByLanguage(texts, `${where}.lines`, 'an object of texts by language code ("EUfr": "…")', (text, at, language) =>
      checkSpokenText(text, at, talk, language),
    ),
  );
  return { line, lines: lines ?? null };
}

function readMessageModel(object: JsonObject, where: string, talk: TalkKind): string | null {
  if (object["messageModel"] === undefined) {
    return null;
  }
  if (talk === "balloon") {
    throw new Error(`${where}.messageModel is only for "talk": "message".`);
  }
  const label = requireText(object, "messageModel", where);
  if (!MESSAGE_LABEL_PATTERN.test(label)) {
    throw new Error(`${where}.messageModel must be a message label ending with "_TalkMessage".`);
  }
  return label;
}

function checkSpokenText(text: string, where: string, talk: TalkKind, language: GameLanguage): void {
  checkTextCodes(text, where);
  if (talk === "balloon") {
    const longest = BALLOON_LINE_LENGTH[language];
    if (!fitsLines(text, BALLOON_LINES_MAX, longest)) {
      throw new Error(`${where}: a balloon has 1 or ${BALLOON_LINES_MAX} lines of at most ${longest} characters, separated by "\n".`);
    }
    return;
  }
  const longest = CONVERSATION_LINE_LENGTH[language];
  const pages = text.split("\n\n");
  if (pages.length > CONVERSATION_PAGES_MAX || !pages.every((page) => fitsLines(page, CONVERSATION_PAGE_LINES, longest))) {
    throw new Error(
      `${where}: a conversation has 1 to ${CONVERSATION_PAGES_MAX} pages separated by an empty line, each of 1 to ` +
        `${CONVERSATION_PAGE_LINES} lines of at most ${longest} characters.`,
    );
  }
}

/** The codes of a text do not show, so they are not counted. */
function fitsLines(text: string, most: number, longest: number): boolean {
  const lines = text.split("\n");
  return lines.length <= most && lines.every((line) => line.length > 0 && !CONTROL_CHARACTER.test(line) && [...withoutTextCodes(line)].length <= longest);
}
