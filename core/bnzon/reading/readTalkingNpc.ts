/**
 * Reads the operation that adds a character that talks.
 *
 * Some choices do not go together: a character that gives a banana needs three lines, a scene needs a conversation…
 * Each rule has its own function here.
 */

import type { JsonObject } from "../../formats/json.ts";
import { requireJsonList, requireJsonObject, requireOneOf } from "../../formats/readJson.ts";
import type { FieldChange } from "../bnzonTypes.ts";
import { type AddTalkingNpcOperation, MORE_BALLOON_KEYS, type MoreBalloon, type SpokenText } from "../characterTypes.ts";
import { readNpcScene } from "./readCamera.ts";
import {
  ifGiven,
  type PatchContext,
  readChangedMap,
  readChanges,
  readFieldPaths,
  readOptionalBoolean,
  readScenarios,
  readTextList,
  requireStageName,
  requireText,
  requireVector,
} from "./readField.ts";
import { readNpcLine, readSpokenText } from "./readNpcLine.ts";
import { readNpcSilhouette } from "./readSilhouette.ts";

/** The fields of a character that name its actor. The patcher chooses them when it makes an actor for the character. */
const ACTOR_FIELDS: readonly string[] = ["UnitConfigName", "ObjectName"];
/** The field that names the file of its dialogue. */
const DIALOGUE_FIELD = "EventFileParamPath";
/**
 * The fields that say what kind of character it is. The patcher chooses them for a character with a body of the author.
 */
const CLASS_FIELDS: readonly string[] = ["ParameterClassName", "UnitConfig.ParameterConfigName", "UnitConfig"];

export function readAddTalkingNpc(json: JsonObject, where: string, context: PatchContext): AddTalkingNpcOperation {
  const npc: AddTalkingNpcOperation = {
    operation: "addTalkingNpc",
    map: readChangedMap(json, "map", where, context),
    scenarios: readScenarios(json, where, context),
    fromMap: ifGiven(json, "fromMap", () => requireStageName(json, "fromMap", where)) ?? null,
    copyOf: requireText(json, "copyOf", where),
    idSeed: requireText(json, "idSeed", where),
    moveTo: requireVector(json, "moveTo", where),
    ...readNpcLine(json, where),
    afterSwitch: ifGiven(json, "afterSwitch", (value) => {
      const at = `${where}.afterSwitch`;
      return readNpcLine(requireJsonObject(value, at, 'an object with "line" (and "talk", "messageModel" if needed)'), at);
    }) ?? null,
    thirdLine: readThirdLine(json, where),
    givesBanana: readOptionalBoolean(json, "givesBanana", where),
    moreBalloons: readMoreBalloons(json, where),
    remove: readFieldPaths(json, "remove", where),
    withoutSubActors: readTextList(json, "withoutSubActors", where),
    silhouette: ifGiven(json, "silhouette", (value) => readNpcSilhouette(value, `${where}.silhouette`)) ?? null,
    scene: ifGiven(json, "scene", (value) => readNpcScene(value, `${where}.scene`)),
    set: readChanges(json, "set", where),
  };
  checkOtherLines(npc, where);
  checkBananaGiver(npc, where);
  checkBody(npc, where);
  checkScene(npc, where);
  return npc;
}

function readThirdLine(json: JsonObject, where: string): SpokenText | null {
  const third = ifGiven(json, "thirdLine", (value) => {
    const at = `${where}.thirdLine`;
    return readSpokenText(requireJsonObject(value, at, 'an object with "line" (and "lines" if needed)'), at, "message");
  });
  return third ?? null;
}

function readMoreBalloons(json: JsonObject, where: string): MoreBalloon[] {
  const list = requireJsonList(json["moreBalloons"] ?? [], `${where}.moreBalloons`, 'a list of { "key", "line" }');
  return list.map((item, index) => {
    const at = `${where}.moreBalloons[${index}]`;
    const balloon = requireJsonObject(item, at, 'an object { "key", "line" }');
    return { key: requireOneOf(MORE_BALLOON_KEYS, balloon["key"], `${at}.key`), ...readSpokenText(balloon, at, "balloon") };
  });
}

/** A character that talks by balloons can have other balloons. One that DK talks to can have a third line. */
function checkOtherLines({ talk, moreBalloons, thirdLine }: AddTalkingNpcOperation, where: string): void {
  if (new Set(moreBalloons.map(({ key }) => key)).size !== moreBalloons.length) {
    throw new Error(`${where}.moreBalloons names a balloon twice.`);
  }
  if (moreBalloons.length > 0 && talk !== "balloon") {
    throw new Error(`${where}.moreBalloons: only a character that talks by balloons has other balloons.`);
  }
  if (thirdLine !== null && talk !== "message") {
    throw new Error(`${where}.thirdLine: only a conversation (talk "message") has a third line.`);
  }
}

function checkBananaGiver({ givesBanana, talk, afterSwitch, thirdLine, set }: AddTalkingNpcOperation, where: string): void {
  if (!givesBanana) {
    return;
  }
  if (talk !== "message" || afterSwitch?.talk !== "message" || thirdLine === null) {
    throw new Error(
      `${where}.givesBanana: a banana giver talks by conversation (talk "message") and has the line it says as it ` +
        `gives ("afterSwitch", talk "message") and the one once DK has the banana ("thirdLine").`,
    );
  }
  checkNotSet(set, [...ACTOR_FIELDS, DIALOGUE_FIELD], where, "a banana giver");
}

/** A character that loses a part, or that has a body of the author, gets an actor that the patcher makes. */
function checkBody({ withoutSubActors, silhouette, set }: AddTalkingNpcOperation, where: string): void {
  if (new Set(withoutSubActors).size !== withoutSubActors.length) {
    throw new Error(`${where}.withoutSubActors names a sub-actor twice.`);
  }
  if (withoutSubActors.length > 0 && silhouette !== null) {
    throw new Error(`${where}: "withoutSubActors" and "silhouette" cannot be used together.`);
  }
  if (withoutSubActors.length > 0) {
    checkNotSet(set, ACTOR_FIELDS, where, "a character without some of its sub-actors");
  }
  if (silhouette !== null) {
    checkNotSet(set, [...ACTOR_FIELDS, ...CLASS_FIELDS], where, "a character with a silhouette of the mod");
  }
}

function checkScene({ scene, talk, givesBanana, withoutSubActors, silhouette, set }: AddTalkingNpcOperation, where: string): void {
  if (scene === undefined || scene === null) {
    return;
  }
  if (talk !== "message") {
    throw new Error(`${where}.scene: only a conversation (talk "message") can show a scene.`);
  }
  if (givesBanana || withoutSubActors.length > 0 || silhouette !== null) {
    throw new Error(`${where}: "scene" cannot be used with "givesBanana", "withoutSubActors" or "silhouette".`);
  }
  checkNotSet(set, ACTOR_FIELDS, where, "a character that shows a scene");
}

/** Stops with an error when the patch changes a field that the patcher chooses. `kind` says for which characters. */
function checkNotSet(set: readonly FieldChange[], fields: readonly string[], where: string, kind: string): void {
  const chosen = set.map(({ field }) => field.join(".")).find((field) => fields.includes(field));
  if (chosen !== undefined) {
    throw new Error(`${where}.set: the patcher chooses "${chosen}" of ${kind}.`);
  }
}
