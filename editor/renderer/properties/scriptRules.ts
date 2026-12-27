/**
 * The steps and the rules of a script, in the Properties of its block.
 */

import { withItemAt, withoutItemAt } from "../../../core/lists.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { newRuleId } from "../../viewer/scripts/scriptBlock.ts";
import {
  type Script,
  SCRIPT_ACTION_KINDS,
  SCRIPT_EVENT_KINDS,
  SCRIPT_LIST_MAX,
  SCRIPT_WAIT_MAX,
  type ScriptAction,
  type ScriptEvent,
  type ScriptRule,
  type ScriptStep,
  START_EVENT_KINDS,
} from "../../viewer/scripts/scriptTypes.ts";
import { text } from "../strings.ts";
import { choiceButtons, controlLine, controlLines, numberField } from "./controls.ts";
import { kindAndTarget } from "./scriptTargets.ts";

type ChangeScript = (next: Partial<Script>) => void;

const NEW_EVENT: ScriptEvent = { kind: "taken", target: "" };
const NEW_ACTION: ScriptAction = { kind: "appear", target: "" };

// ---------- The steps: one start, then what happens, in order ----------

export function stepSections(script: Script, change: ChangeScript): HTMLElement[] {
  const words = text.script;
  const setSteps = (steps: readonly ScriptStep[]): void => change({ steps });
  const sections = script.steps.flatMap((step, index) => {
    const setStep = (next: ScriptStep): void => setSteps(withItemAt(script.steps, index, next));
    const remove = removeButton(() => setSteps(withoutItemAt(script.steps, index)));
    const lines = controlLines(
      waitLine(step.wait, (wait) => setStep({ ...step, wait }), remove),
      ...actionLines(script, step.then, (then) => setStep({ ...step, then })),
    );
    return [makeElement("h3", words.step(index + 1)), lines];
  });
  const add = addButton(words.addStep, script.steps.length, () => setSteps([...script.steps, { wait: 0, then: [] }]));
  return [controlLines(startLine(script, change)), ...sections, add];
}

/** What starts the script. A script with steps cannot start after a rule, nor after another script. */
function startLine(script: Script, change: ChangeScript): HTMLElement {
  const kinds = START_EVENT_KINDS.map((kind) => [kind, text.script.events[kind]] as const);
  const start = START_EVENT_KINDS.some((kind) => kind === script.start?.kind) ? script.start : null;
  return controlLine(text.script.start, "", kindAndTarget(script, null, kinds, start ?? NEW_EVENT, (next) => change({ start: next })));
}

// ---------- The rules: each one waits for its events ----------

export function ruleSections(script: Script, change: ChangeScript): HTMLElement[] {
  const words = text.script;
  const setRules = (rules: readonly ScriptRule[]): void => change({ rules });
  const sections = script.rules.flatMap((rule, index) => {
    const setRule = (next: ScriptRule): void => setRules(withItemAt(script.rules, index, next));
    const remove = removeButton(() => setRules(withoutItemAt(script.rules, index)));
    const lines = controlLines(
      whenLine(rule, setRule, remove),
      ...eventLines(script, rule, setRule),
      waitLine(rule.wait, (wait) => setRule({ ...rule, wait })),
      ...actionLines(script, rule.then, (then) => setRule({ ...rule, then })),
    );
    return [makeElement("h3", words.rule(rule.id)), lines];
  });
  const addRule = (): void => setRules([...script.rules, { id: newRuleId(script.rules), when: "all", events: [NEW_EVENT], wait: 0, then: [] }]);
  return [...sections, addButton(words.addRule, script.rules.length, addRule)];
}

/** Whether the rule waits for all its events, or for one of them. */
function whenLine(rule: ScriptRule, setRule: (rule: ScriptRule) => void, remove: HTMLElement): HTMLElement {
  const choices = [
    { value: "all", name: text.script.all },
    { value: "any", name: text.script.any },
  ] as const;
  return controlLine(text.script.when, "", choiceButtons(choices, rule.when, (when) => setRule({ ...rule, when })), remove);
}

function eventLines(script: Script, rule: ScriptRule, setRule: (rule: ScriptRule) => void): HTMLElement[] {
  const kinds = SCRIPT_EVENT_KINDS.map((kind) => [kind, text.script.events[kind]] as const);
  const setEvents = (events: readonly ScriptEvent[]): void => setRule({ ...rule, events });
  const lines = rule.events.map((event, index) => {
    const menus = kindAndTarget(script, rule.id, kinds, event, (next) => setEvents(withItemAt(rule.events, index, next)));
    return controlLine("", "", menus, removeButton(() => setEvents(withoutItemAt(rule.events, index))));
  });
  const add = addButton(text.script.addEvent, rule.events.length, () => setEvents([...rule.events, NEW_EVENT]));
  return [...lines, controlLine("", "", add)];
}

// ---------- What the steps and the rules share ----------

/** The actions of a step or of a rule, one on each line. */
function actionLines(script: Script, actions: readonly ScriptAction[], setActions: (actions: readonly ScriptAction[]) => void): HTMLElement[] {
  const words = text.script;
  const kinds = SCRIPT_ACTION_KINDS.map((kind) => [kind, words.actions[kind]] as const);
  const lines = actions.map((action, index) => {
    const menus = kindAndTarget(script, null, kinds, action, (next) => setActions(withItemAt(actions, index, next)));
    return controlLine(index === 0 ? words.then : "", "", menus, removeButton(() => setActions(withoutItemAt(actions, index))));
  });
  const add = addButton(words.addAction, actions.length, () => setActions([...actions, NEW_ACTION]));
  return [...lines, controlLine("", "", add)];
}

/** How long to wait before the actions, in seconds. */
function waitLine(wait: number, setWait: (wait: number) => void, end?: HTMLElement): HTMLElement {
  const field = numberField(wait, { low: 0, high: SCRIPT_WAIT_MAX, step: 0.5 }, setWait);
  return controlLine(text.script.wait, text.script.waitHelp, field, end);
}

function removeButton(remove: () => void): HTMLButtonElement {
  const button = makeElement("button", "", "icon-button");
  button.append(icon("trash", 14));
  button.title = text.script.remove;
  button.addEventListener("click", remove);
  return button;
}

/** Adds an item to a list that has `count` of them. It is greyed when the list is full. */
function addButton(name: string, count: number, add: () => void): HTMLButtonElement {
  const button = makeElement("button");
  button.append(icon("add", 14), makeElement("span", name));
  button.disabled = count >= SCRIPT_LIST_MAX;
  button.addEventListener("click", add);
  return button;
}
