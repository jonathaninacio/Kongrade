/**
 * A Script block's Properties for the AI, as Create shows them (viewer.ts `showScriptDetails`), with the same choices:
 * its memory, its colour, its form ("steps" or "rules"; a "lanes" script is made in the Script environment, so only its
 * memory and colour are here), the start and steps of the "steps" form, the rules of the "rules" form. Each event or
 * action names a copy among those its kind can name (`scriptChoicesOf`, the window's menus), or "" while none is chosen;
 * "bananas" names none (how many of the mod's bananas, or all).
 */

import { bakedLeads } from "./bakedGroups.ts";
import { inShownOrder } from "./elementOrder.ts";
import type { AssetOfPlacement } from "./modExport.ts";
import { bananasOf, scriptTargetOf } from "./modExport.ts";
import { changedShot } from "./aiCameras.ts";
import type { ModDocument } from "./modDocument.ts";
import { shotOfScript, withScriptKeepingCamera, withShotOfScript } from "./scriptCamera.ts";
import {
  isScriptBlock,
  newRuleId,
  readBananaCount,
  SCRIPT_ACTION_KINDS,
  SCRIPT_COLORS,
  SCRIPT_EVENT_KINDS,
  SCRIPT_LIST_MAX,
  SCRIPT_WAIT_MAX,
  scriptOf,
  type Script,
  type ScriptAction,
  type ScriptActionKind,
  type ScriptColor,
  type ScriptEvent,
  type ScriptEventKind,
  type ScriptRule,
  type ScriptStep,
} from "./scriptBlock.ts";
import { SCRIPT_WANTED, type ScriptTargetKind } from "./scriptExport.ts";

/** The copies whose kind for the scripts is one of `kinds`, by id and shown name, in their shown order (elementOrder.ts). */
export function scriptCopiesOf(document: ModDocument, assetOf: AssetOfPlacement, kinds: readonly ScriptTargetKind[]): [string, string][] {
  const leads = bakedLeads(document.placements);
  const groups = new Map<string, string>();
  const found = document.placements.filter((placement) => {
    const target = scriptTargetOf(document, assetOf, placement.id);
    // Blocks baked together are one object: offered once, by the first one, under their group's name.
    const lead = leads.get(placement.id);
    if (target !== null && lead !== undefined) {
      groups.set(placement.id, target.label);
    }
    return target !== null && kinds.includes(target.kind) && (lead === undefined || lead === placement.id);
  });
  return inShownOrder(document, assetOf, found, (placement) => groups.get(placement.id)).map((placement) => [placement.id, groups.get(placement.id) ?? placement.label]);
}

/** The other Script blocks an event of the block `scriptId` can wait for, in their shown order. */
export function otherScriptsOf(document: ModDocument, assetOf: AssetOfPlacement, scriptId: string): [string, string][] {
  const others = document.placements.filter((placement) => isScriptBlock(placement) && placement.id !== scriptId);
  return inShownOrder(document, assetOf, others).map((placement) => [placement.id, placement.label]);
}

/**
 * The copies an event or action of the Script block `scriptId` can name, by kind, as id and label: for "rule", the
 * script's other rules; for "script", the other Script blocks; for "bananas", none (it counts them all); else the copies
 * the kind fits.
 */
export function scriptChoicesOf(
  document: ModDocument,
  assetOf: AssetOfPlacement,
  scriptId: string,
  rules: readonly Pick<ScriptRule, "id">[],
  kind: ScriptEventKind | ScriptActionKind,
  ownRule: string | null,
  ruleName: (id: string) => string = (id) => `Rule ${id}`,
): [string, string][] {
  if (kind === "rule") {
    return rules.filter((rule) => rule.id !== ownRule).map((rule) => [rule.id, ruleName(rule.id)]);
  }
  // Another Script block, played to its end ("After").
  if (kind === "script") {
    return otherScriptsOf(document, assetOf, scriptId);
  }
  return kind === "bananas" ? [] : scriptCopiesOf(document, assetOf, SCRIPT_WANTED[kind]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function choice<Choice extends string>(value: unknown, list: readonly Choice[], where: string): Choice {
  if (typeof value !== "string" || !(list as readonly string[]).includes(value)) {
    throw new Error(`${where} must be one of ${list.join(", ")}.`);
  }
  return value as Choice;
}

function list(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value) || value.length > SCRIPT_LIST_MAX) {
    throw new Error(`${where} must be a list of at most ${SCRIPT_LIST_MAX}.`);
  }
  return value;
}

function wait(value: unknown, where: string): number {
  if (value === undefined) {
    return 0;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > SCRIPT_WAIT_MAX) {
    throw new Error(`${where} must be a number of seconds from 0 to ${SCRIPT_WAIT_MAX}.`);
  }
  return value;
}

/**
 * The document with a Script block's Properties changed. Those not given stay. `steps` and `rules` replace the whole
 * list (both forms are kept, as the window keeps them: changing the form loses nothing). A rule without an id gets a
 * new one, as the window's "Add a rule". `camera`: its Camera card (null takes it away).
 */
export function withScriptChanged(document: ModDocument, assetOf: AssetOfPlacement, id: unknown, given: Readonly<Record<string, unknown>>): ModDocument {
  const placement = document.placements.find((candidate) => candidate.id === id);
  if (placement === undefined) {
    throw new Error(`The mod has no element ${String(id)}.`);
  }
  if (!isScriptBlock(placement)) {
    throw new Error(`${placement.label} is not a Script block.`);
  }
  const current = scriptOf(placement);
  const next: { -readonly [Key in keyof Script]: Script[Key] } = { ...current };
  if (given["remembered"] !== undefined) {
    if (typeof given["remembered"] !== "boolean") {
      throw new Error("remembered must be true (its effect stays after a sublayer reload) or false (it resets and can play again).");
    }
    next.remembered = given["remembered"];
  }
  if (given["color"] !== undefined) {
    next.color = choice(given["color"], Object.keys(SCRIPT_COLORS) as ScriptColor[], "color");
  }
  const lanesOnly = ["form", "start", "steps", "rules"].filter((key) => given[key] !== undefined);
  if (current.form === "lanes" && lanesOnly.length > 0) {
    throw new Error(`This script is made in the Script environment (lanes): its Properties offer only its memory, colour and camera, not ${lanesOnly.join(", ")}.`);
  }
  if (given["form"] !== undefined) {
    next.form = choice(given["form"], ["steps", "rules"] as const, "form");
  }
  // Rules first: the events of kind "rule" name the script's rules as they will be.
  if (given["rules"] !== undefined) {
    const read = list(given["rules"], "rules");
    const ids: string[] = [];
    for (const [index, item] of read.entries()) {
      const asked = isRecord(item) ? item["id"] : undefined;
      if (asked === undefined) {
        ids.push(newRuleId({ ...next, rules: ids.map((taken) => ({ id: taken, when: "all", events: [], wait: 0, then: [] })) }));
      } else if (typeof asked !== "string" || asked === "" || asked.length > 64 || ids.includes(asked)) {
        throw new Error(`rules.${index}.id must be a new id of at most 64 characters (or none: a new one is given).`);
      } else {
        ids.push(asked);
      }
    }
    const rules = ids.map((ruleId) => ({ id: ruleId }));
    next.rules = read.map((item, index): ScriptRule => {
      const where = `rules.${index}`;
      if (!isRecord(item)) {
        throw new Error(`${where} must be an object.`);
      }
      const ruleId = ids[index] ?? "";
      return {
        id: ruleId,
        when: item["when"] === undefined ? "all" : choice(item["when"], ["all", "any"] as const, `${where}.when`),
        events: list(item["events"] ?? [], `${where}.events`).map((event, at) => readEvent(document, assetOf, placement.id, rules, event, `${where}.events.${at}`, SCRIPT_EVENT_KINDS, ruleId)),
        wait: wait(item["wait"], `${where}.wait`),
        then: readActions(document, assetOf, placement.id, item["then"], `${where}.then`),
      };
    });
  }
  if (given["start"] !== undefined) {
    next.start = given["start"] === null ? null : readEvent(document, assetOf, placement.id, next.rules, given["start"], "start", START_EVENT_KINDS, null);
  }
  if (given["steps"] !== undefined) {
    next.steps = list(given["steps"], "steps").map((item, index): ScriptStep => {
      if (!isRecord(item)) {
        throw new Error(`steps.${index} must be an object.`);
      }
      return { wait: wait(item["wait"], `steps.${index}.wait`), then: readActions(document, assetOf, placement.id, item["then"], `steps.${index}.then`) };
    });
  }
  const scripted = withScriptKeepingCamera(document, placement.id, next);
  const camera = given["camera"];
  const changed = camera === undefined ? scripted : withShotOfScript(scripted, placement.id, camera === null ? null : changedShot(scripted, shotOfScript(scripted, placement.id), camera, "camera"));
  // Its name, as the Script panel's Name field: 1 to SCRIPT_NAME_MAX characters.
  if (given["name"] === undefined) {
    return changed;
  }
  const name = typeof given["name"] === "string" ? given["name"].trim() : "";
  if (name === "" || name.length > SCRIPT_NAME_MAX) {
    throw new Error(`name must be a text of 1 to ${SCRIPT_NAME_MAX} characters.`);
  }
  return { ...changed, placements: changed.placements.map((each) => (each.id === placement.id ? { ...each, label: name } : each)) };
}

/** The events the "steps" form can start with (its Properties' menu): any but another script or rule. */
export const START_EVENT_KINDS = ["taken", "bananas", "entered", "beaten", "broken", "objectBroken", "talked"] as const satisfies readonly ScriptEventKind[];

/** The longest name a Script block takes (the Script panel's Name field). */
export const SCRIPT_NAME_MAX = 200;

/** One event: its kind among `kinds`, its target "" or one of the window's choices for that kind ("bananas": its count). */
function readEvent(
  document: ModDocument,
  assetOf: AssetOfPlacement,
  scriptId: string,
  rules: readonly Pick<ScriptRule, "id">[],
  value: unknown,
  where: string,
  kinds: readonly ScriptEventKind[],
  ownRule: string | null,
): ScriptEvent {
  if (!isRecord(value)) {
    throw new Error(`${where} must be an object { kind, target }.`);
  }
  const kind = choice(value["kind"], kinds, `${where}.kind`);
  if (kind === "bananas") {
    if (value["count"] === undefined || value["count"] === null) {
      return { kind, target: "" };
    }
    const total = bananasOf(document, assetOf).length;
    if (total === 0) {
      throw new Error(`${where}.count: the mod has no banana to count yet (without a count, it waits for all of them).`);
    }
    return { kind, target: "", count: readBananaCount(value["count"], `${where}.count`, total) };
  }
  if (value["count"] !== undefined) {
    throw new Error(`${where}.count is only for an event of kind "bananas".`);
  }
  return { kind, target: target(document, assetOf, scriptId, rules, kind, ownRule, value["target"], `${where}.target`) };
}

function readActions(document: ModDocument, assetOf: AssetOfPlacement, scriptId: string, value: unknown, where: string): ScriptAction[] {
  return list(value ?? [], where).map((item, index) => {
    if (!isRecord(item)) {
      throw new Error(`${where}.${index} must be an object { kind, target }.`);
    }
    const kind = choice(item["kind"], SCRIPT_ACTION_KINDS, `${where}.${index}.kind`);
    return { kind, target: target(document, assetOf, scriptId, [], kind, null, item["target"], `${where}.${index}.target`) };
  });
}

function target(
  document: ModDocument,
  assetOf: AssetOfPlacement,
  scriptId: string,
  rules: readonly Pick<ScriptRule, "id">[],
  kind: ScriptEventKind | ScriptActionKind,
  ownRule: string | null,
  value: unknown,
  where: string,
): string {
  if (value === undefined || value === "") {
    return "";
  }
  const offered = scriptChoicesOf(document, assetOf, scriptId, rules, kind, ownRule);
  if (typeof value !== "string" || !offered.some(([choiceId]) => choiceId === value)) {
    throw new Error(
      `${where} must be "" (none chosen yet) or what a ${kind} can name: ${offered.length === 0 ? "nothing in the mod yet" : offered.map(([choiceId, label]) => `${choiceId} (${label})`).join(", ")}.`,
    );
  }
  return value;
}
