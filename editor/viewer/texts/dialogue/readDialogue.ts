/**
 * Reads what a character says from a saved session.
 */

import { isJsonObject, type JsonObject, type JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, listOf, oneOf } from "../../../../core/formats/jsonReaders.ts";
import { DEFAULT_SCENE_SHOT, readSceneShot } from "../../blocks/cameras/sceneShot.ts";
import { ID_MAX } from "../../document/read/commonReaders.ts";
import { readLanguageTexts } from "../languageTexts.ts";
import { DIALOGUE_KINDS } from "./dialogueKinds.ts";
import { DIALOGUE_LINES, type LineKey } from "./dialogueLines.ts";
import type { DialogueLine, NpcDialogue, SwitchRef } from "./npcDialogue.ts";

/** A line that the session does not have is empty. A line that the kind does not have is left out. */
export function readDialogue(value: JsonValue | undefined, where: string): NpcDialogue {
  const { read, readIfGiven } = fieldsOf(value, where);
  const kind = read("kind", oneOf(DIALOGUE_KINDS));
  const saved = read("lines", listOf((line) => line)).filter(isJsonObject);
  const lines = DIALOGUE_LINES[kind].map((key) => readLine(key, saved.find((line) => line["key"] === key), `${where}.lines.${key}`));
  switch (kind) {
    case "banana":
      return { kind, bananaName: read("bananaName", readLanguageTexts), lines };
    case "scene":
      return { kind, scene: readIfGiven("scene", readSceneShot) ?? DEFAULT_SCENE_SHOT, lines };
    default:
      return { kind, lines };
  }
}

function readLine(key: LineKey, line: JsonObject | undefined, where: string): DialogueLine {
  return { key, texts: readLanguageTexts(line?.["texts"]), switch: readSwitchRef(line?.["switch"] ?? null, `${where}.switch`) };
}

function readSwitchRef(value: JsonValue, where: string): SwitchRef | null {
  if (value === null) {
    return null;
  }
  const { read } = fieldsOf(value, where, "a switch, or null");
  return { kind: read("kind", oneOf(["mod", "game"])), id: read("id", filledTextUpTo(ID_MAX)) };
}
