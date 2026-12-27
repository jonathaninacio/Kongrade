/**
 * Reads the script of a saved session.
 */

import type { JsonValue } from "../../../core/formats/json.ts";
import { fieldsOf, type JsonReader, listOf, numberIn, oneOf, orNull, readYesOrNo, textUpTo, wholeNumberIn } from "../../../core/formats/jsonReaders.ts";
import { withoutUndefined } from "../../../core/objects.ts";
import { readSceneShot } from "../blocks/cameras/sceneShot.ts";
import { ID_MAX } from "../document/read/commonReaders.ts";
import {
  type Script,
  SCRIPT_ACTION_KINDS,
  SCRIPT_BANANAS_MAX,
  SCRIPT_CARD_KINDS,
  SCRIPT_COLOR_NAMES,
  SCRIPT_EVENT_KINDS,
  SCRIPT_FORMS,
  SCRIPT_LIST_MAX,
  SCRIPT_WAIT_MAX,
  SCRIPT_WHENS,
  type ScriptAction,
  type ScriptCard,
  type ScriptEvent,
  type ScriptLanes,
  type ScriptRule,
  type ScriptStep,
} from "./scriptTypes.ts";

const readTarget = textUpTo(ID_MAX);
export const readWait = numberIn([0, SCRIPT_WAIT_MAX]);

export function readScript(value: JsonValue | undefined, where: string): Script {
  const { read, readIfGiven } = fieldsOf(value, where);
  return withoutUndefined({
    form: read("form", oneOf(SCRIPT_FORMS)),
    remembered: read("remembered", readYesOrNo),
    color: read("color", oneOf(SCRIPT_COLOR_NAMES)),
    start: read("start", orNull(readEvent)),
    steps: read("steps", shortListOf(readStep)),
    rules: read("rules", shortListOf(readRule)),
    lanes: readIfGiven("lanes", readLanes),
    camera: readIfGiven("camera", readSceneShot),
  });
}

export function shortListOf<Item>(reader: JsonReader<Item>): JsonReader<Item[]> {
  return listOf(reader, SCRIPT_LIST_MAX);
}

function readEvent(value: JsonValue | undefined, where: string): ScriptEvent {
  const { read, readIfGiven } = fieldsOf(value, where);
  const kind = read("kind", oneOf(SCRIPT_EVENT_KINDS));
  if (kind !== "bananas") {
    return { kind, target: read("target", readTarget) };
  }
  const count = readIfGiven("count", wholeNumberIn([1, SCRIPT_BANANAS_MAX]));
  return count === undefined ? { kind, target: "" } : { kind, target: "", count };
}

function readAction(value: JsonValue | undefined, where: string): ScriptAction {
  const { read } = fieldsOf(value, where);
  return { kind: read("kind", oneOf(SCRIPT_ACTION_KINDS)), target: read("target", readTarget) };
}

function readStep(value: JsonValue | undefined, where: string): ScriptStep {
  const { read } = fieldsOf(value, where);
  return { wait: read("wait", readWait), then: read("then", shortListOf(readAction)) };
}

function readRule(value: JsonValue | undefined, where: string): ScriptRule {
  const { read } = fieldsOf(value, where);
  return {
    id: read("id", readTarget),
    when: read("when", oneOf(SCRIPT_WHENS)),
    events: read("events", shortListOf(readEvent)),
    wait: read("wait", readWait),
    then: read("then", shortListOf(readAction)),
  };
}

function readCard(value: JsonValue | undefined, where: string): ScriptCard {
  const { read } = fieldsOf(value, where);
  const kind = read("kind", oneOf(SCRIPT_CARD_KINDS));
  switch (kind) {
    case "wait":
      return { kind, seconds: read("seconds", readWait) };
    case "replace":
      return { kind, from: read("from", readTarget), to: read("to", readTarget), place: read("place", readYesOrNo) };
    default:
      return { kind, target: read("target", readTarget) };
  }
}

function readLanes(value: JsonValue | undefined, where: string): ScriptLanes {
  const { read } = fieldsOf(value, where);
  const rows = read("rows", shortListOf(shortListOf(readCard)));
  if (rows.length === 0) {
    throw new Error(`${where}.rows must have one row at least.`);
  }
  return { when: read("when", oneOf(SCRIPT_WHENS)), events: read("events", shortListOf(readEvent)), rows };
}
