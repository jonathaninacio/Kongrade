/**
 * The switches of the rules: each rule of a script turns a switch on once it has played. What the rule does then reads
 * this switch, and so do the rules that wait for it.
 */

import { readsSwitch, vectorFields } from "../../../../core/bnzon/writtenValues.ts";
import { scriptEndRule } from "../../scripts/scriptRules.ts";
import type { ScriptEvent, ScriptRule } from "../../scripts/scriptTypes.ts";
import { bananasSwitch, eventSwitch } from "./eventSwitches.ts";
import { gate, type GatePlace, keptSwitch } from "./gates.ts";
import type { ScriptDraft, SwitchRef } from "./scriptDraft.ts";
import { TIMER_WALL_MODEL } from "./scriptObjects.ts";
import type { RunScript, ScriptRun } from "./scriptRun.ts";
import { addWatcher } from "./watchers.ts";

/** How far under its script the invisible wall of a wait goes, in metres. The player never meets it there. */
const TIMER_WALL_DEPTH = 30;

/**
 * The switch that turns on once a rule has played. Null when the rule can never play: an event has no element, or two
 * rules wait for each other. `path` holds the rules that are already waiting for this one.
 */
export function ruleSwitch(run: ScriptRun, script: RunScript, ruleId: string, path: readonly string[] = []): SwitchRef | null {
  const key = `${script.block.id}|${ruleId}`;
  const known = run.playedRules.get(key);
  if (known !== undefined) {
    return known;
  }
  const rule = script.rules.find(({ id }) => id === ruleId);
  if (rule === undefined || path.includes(key)) {
    return null;
  }
  const events = rule.events.map((event) => eventOf(run, script, event, [...path, key]));
  const inputs = events.filter((ref) => ref !== null);
  const canPlay = inputs.length > 0 && (rule.when === "any" || inputs.length === events.length);
  const played = canPlay ? playedSwitch(run.draft, script, rule, inputs) : null;
  run.playedRules.set(key, played);
  return played;
}

/** The switch of one event of a rule. */
function eventOf(run: ScriptRun, script: RunScript, event: ScriptEvent, path: readonly string[]): SwitchRef | null {
  const at = script.block.position;
  switch (event.kind) {
    case "rule":
      return ruleSwitch(run, script, event.target, path);
    case "script":
      return scriptSwitch(run, event.target, path);
    case "bananas":
      return bananasSwitch(run, event.count, at);
    default:
      return eventSwitch(run, { kind: event.kind, id: event.target, scriptPlace: at });
  }
}

/** The switch that turns on once another script has played to its end. */
function scriptSwitch(run: ScriptRun, id: string, path: readonly string[]): SwitchRef | null {
  const other = run.scripts.find(({ block }) => block.id === id);
  const end = other === undefined ? null : scriptEndRule(other.script);
  return other === undefined || end === null ? null : ruleSwitch(run, other, end, path);
}

/** Joins the events of a rule, then its wait, into one switch. */
function playedSwitch(draft: ScriptDraft, { block, script }: RunScript, rule: ScriptRule, inputs: readonly SwitchRef[]): SwitchRef {
  const seed = `script/${block.id}/${rule.id}`;
  const place: GatePlace = { seed, at: block.position, comment: `${block.label} ${rule.id}` };
  const [only] = inputs;
  const isSaved = rule.wait === 0 ? script.remembered : inputs.some((input) => input.saved);
  const joined = only !== undefined && inputs.length === 1 ? only : gate(draft, rule.when, inputs, isSaved, { ...place, seed: `${seed}/gate` });
  const played = rule.wait > 0 ? afterWait(draft, rule.wait, joined, place) : joined;
  return script.remembered ? keptSwitch(draft, played, { ...place, seed: `${seed}/keep` }) : played;
}

/**
 * The switch that turns on some seconds after another one.
 *
 * The game has no timer for this. But one of its watchers can say, after a delay, that an object is gone. So the first
 * switch takes an invisible wall away, and a watcher waits for the end of that wall.
 */
function afterWait(draft: ScriptDraft, seconds: number, start: SwitchRef, { seed, at, comment }: GatePlace): SwitchRef {
  const wall = `${seed}/timer-wall`;
  draft.addObject(TIMER_WALL_MODEL, wall, [at[0], at[1] - TIMER_WALL_DEPTH, at[2]], {
    comment: `MOD: ${comment}, the timer's invisible wall`,
    ...vectorFields("Scale", [1, 1, 1]),
    [`Links.${start.saved ? "SwitchSaveKill" : "SwitchKill"}`]: readsSwitch(start.seed),
  });
  const turnsOn = draft.newSwitch({ seed: `${seed}/timer`, saved: false, comment: `${comment} after ${seconds} s` });
  addWatcher(draft, { seed: `${seed}/watcher`, watched: wall, delay: seconds, turnsOn, at, comment: `${comment}, wait ${seconds} s`, holds: false });
  return turnsOn;
}
