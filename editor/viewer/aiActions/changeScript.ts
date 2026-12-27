/**
 * Changes a Script block for the AI, as its Properties do.
 *
 * The Properties show the scripts in the form of steps or of rules. A script in the form of rows is made on the Script
 * page: only its name, its memory, its colour and its camera change here.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import {
  fieldsOf,
  filledTextUpTo,
  type JsonFields,
  type JsonReader,
  oneOf,
  orNull,
  ownFieldsOf,
  readYesOrNo,
  wholeNumberIn,
} from "../../../core/formats/jsonReaders.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { withPlacementChanged } from "../document/placementList.ts";
import { ID_MAX } from "../document/read/commonReaders.ts";
import type { AssetOfPlacement } from "../export/exportTypes.ts";
import { bananasOf } from "../export/scriptedMod.ts";
import { readWait, shortListOf } from "../scripts/readScript.ts";
import { shotOfScript, withScriptKeepingCamera, withShotOfScript } from "../scripts/sceneOfScript.ts";
import { isScriptBlock, newRuleId, SCRIPT_NAME_MAX, scriptOf } from "../scripts/scriptBlock.ts";
import { type ChoicePlace, scriptChoices } from "../scripts/scriptChoices.ts";
import {
  type Script,
  SCRIPT_ACTION_KINDS,
  SCRIPT_COLOR_NAMES,
  SCRIPT_EVENT_KINDS,
  SCRIPT_WHENS,
  type ScriptAction,
  type ScriptActionKind,
  type ScriptEvent,
  type ScriptEventKind,
  type ScriptRule,
  type ScriptStep,
  START_EVENT_KINDS,
} from "../scripts/scriptTypes.ts";
import { readName } from "./elementList.ts";
import { elementOfKind } from "./elements.ts";
import { readScene } from "./readScene.ts";

/** The fields that a script in the form of rows does not have here. */
const NOT_FOR_ROWS = ["form", "start", "steps", "rules"];

/** `steps` and `rules` replace the whole list. */
export function withScriptChanged(document: ModDocument, assetOf: AssetOfPlacement, id: JsonValue | undefined, given: JsonObject): ModDocument {
  const block = elementOfKind(document, id, isScriptBlock, "a Script block");
  const fields = ownFieldsOf(given);
  const script = new ScriptReader(document, assetOf, block.id).read(scriptOf(block), given);
  const scripted = withScriptKeepingCamera(document, block.id, script);
  return withNameRead(withSceneRead(scripted, block.id, fields), block.id, fields);
}

/** Null takes the scene away. */
function withSceneRead(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const current = shotOfScript(document, id);
  const shot = readIfGiven("camera", orNull((value, where) => readScene(document, current, value, where)));
  return shot === undefined ? document : withShotOfScript(document, id, shot);
}

function withNameRead(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const label = readIfGiven("name", (value) => readName(value, SCRIPT_NAME_MAX));
  return label === undefined ? document : withPlacementChanged(document, id, (placement) => ({ ...placement, label }));
}

/** Reads a script that can only name what the menus of the Properties offer. */
class ScriptReader {
  readonly #document: ModDocument;
  readonly #assetOf: AssetOfPlacement;
  readonly #scriptId: string;

  constructor(document: ModDocument, assetOf: AssetOfPlacement, scriptId: string) {
    this.#document = document;
    this.#assetOf = assetOf;
    this.#scriptId = scriptId;
  }

  read(current: Script, given: JsonObject): Script {
    const refused = NOT_FOR_ROWS.filter((name) => given[name] !== undefined);
    if (current.form === "lanes" && refused.length > 0) {
      throw new Error(
        `This script is made in the Script environment. Here you can only change its name, remembered, color and camera, not ${refused.join(", ")}.`,
      );
    }
    const { readIfGiven } = ownFieldsOf(given);
    const start = readIfGiven("start", orNull(this.#eventReader(START_EVENT_KINDS, [])));
    return {
      ...current,
      form: readIfGiven("form", oneOf(["steps", "rules"])) ?? current.form,
      remembered: readIfGiven("remembered", readYesOrNo) ?? current.remembered,
      color: readIfGiven("color", oneOf(SCRIPT_COLOR_NAMES)) ?? current.color,
      start: start === undefined ? current.start : start,
      steps: readIfGiven("steps", shortListOf(this.#readStep)) ?? current.steps,
      rules: this.#readRules(readIfGiven("rules", shortListOf(readRuleFields))) ?? current.rules,
    };
  }

  readonly #readStep: JsonReader<ScriptStep> = (value, where) => {
    const { readIfGiven } = fieldsOf(value, where);
    return { wait: readIfGiven("wait", readWait) ?? 0, then: readIfGiven("then", shortListOf(this.#readAction)) ?? [] };
  };

  /** A rule can wait for any other rule of the list, so all the ids are read first. */
  #readRules(rules: readonly JsonFields[] | undefined): ScriptRule[] | undefined {
    if (rules === undefined) {
      return undefined;
    }
    const ids = ruleIds(rules);
    return rules.map(({ readIfGiven }, index) => {
      const otherRules = ids.filter((_, other) => other !== index);
      return {
        id: ids[index]?.id ?? "",
        when: readIfGiven("when", oneOf(SCRIPT_WHENS)) ?? "all",
        events: readIfGiven("events", shortListOf(this.#eventReader(SCRIPT_EVENT_KINDS, otherRules))) ?? [],
        wait: readIfGiven("wait", readWait) ?? 0,
        then: readIfGiven("then", shortListOf(this.#readAction)) ?? [],
      };
    });
  }

  #eventReader(kinds: readonly ScriptEventKind[], otherRules: ChoicePlace["otherRules"]): JsonReader<ScriptEvent> {
    return (value, where) => {
      const fields = fieldsOf(value, where, "an object { kind, target }");
      const kind = fields.read("kind", oneOf(kinds));
      if (kind === "bananas") {
        return this.#readBananas(fields);
      }
      if (fields.readIfGiven("count", () => true)) {
        throw new Error(`${where}.count is only for an event of kind "bananas".`);
      }
      return { kind, target: this.#readTarget(fields, kind, otherRules) };
    };
  }

  /** Without a count, the script waits for all the bananas of the mod. */
  #readBananas({ readIfGiven }: JsonFields): ScriptEvent {
    const total = bananasOf(this.#document, this.#assetOf).length;
    const count = readIfGiven(
      "count",
      orNull((value, where) => {
        if (total === 0) {
          throw new Error(`${where}: the mod has no banana to count yet. Leave count out to wait for all of them.`);
        }
        return wholeNumberIn([1, total])(value, where);
      }),
    );
    return { kind: "bananas", target: "", ...(count === undefined || count === null ? {} : { count }) };
  }

  readonly #readAction: JsonReader<ScriptAction> = (value, where) => {
    const fields = fieldsOf(value, where, "an object { kind, target }");
    const kind = fields.read("kind", oneOf(SCRIPT_ACTION_KINDS));
    return { kind, target: this.#readTarget(fields, kind, []) };
  };

  /** Empty while none is chosen. */
  #readTarget({ readIfGiven }: JsonFields, kind: ScriptEventKind | ScriptActionKind, otherRules: ChoicePlace["otherRules"]): string {
    const choices = scriptChoices(this.#document, this.#assetOf, { scriptId: this.#scriptId, otherRules }, kind);
    const target = readIfGiven("target", (value, where) => {
      if (value !== "" && !choices.some(([id]) => id === value)) {
        const offered = choices.length === 0 ? "nothing in the mod yet" : choices.map(([id, name]) => `${id} (${name})`).join(", ");
        throw new Error(`${where} must be "" when none is chosen yet, or an element that ${kind} can name: ${offered}.`);
      }
      return String(value);
    });
    return target ?? "";
  }
}

function readRuleFields(value: JsonValue | undefined, where: string): JsonFields {
  return fieldsOf(value, where);
}

/** The id of each rule. A rule that has none gets a new one. */
function ruleIds(rules: readonly JsonFields[]): Pick<ScriptRule, "id">[] {
  const given = rules.map(({ readIfGiven }) => readIfGiven("id", filledTextUpTo(ID_MAX)));
  const taken = given.flatMap((id) => (id === undefined ? [] : [{ id }]));
  if (new Set(taken.map(({ id }) => id)).size < taken.length) {
    throw new Error("Two rules cannot have the same id.");
  }
  return given.map((id) => {
    if (id !== undefined) {
      return { id };
    }
    const made = { id: newRuleId(taken) };
    taken.push(made);
    return made;
  });
}
