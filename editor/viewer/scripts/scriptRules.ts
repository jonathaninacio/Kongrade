/**
 * Turns any script into rules. The export only knows this form.
 *
 * The steps become a chain of rules: "s2" waits for "s1". The rows become one chain each: "l1.1", "l1.2"… and all of
 * them wait for "l0", which has the events. What the user has not chosen yet is left out.
 */

import { cardActions, lanesOf } from "./scriptLanes.ts";
import { isEventSet, type Script, SCRIPT_WAIT_MAX, type ScriptAction, type ScriptCard, type ScriptLanes, type ScriptRule } from "./scriptTypes.ts";

const EVENTS_RULE = "l0";

export function scriptRules(script: Script): ScriptRule[] {
  switch (script.form) {
    case "steps":
      return stepsRules(script);
    case "rules":
      return ownRules(script);
    case "lanes":
      return lanesRules(lanesOf(script));
  }
}

function chosen(actions: readonly ScriptAction[]): ScriptAction[] {
  return actions.filter(({ target }) => target !== "");
}

function stepsRules({ start, steps }: Script): ScriptRule[] {
  if (start === null || !isEventSet(start) || start.kind === "rule") {
    return [];
  }
  return steps.map(({ wait, then }, index) => ({
    id: `s${index + 1}`,
    when: "all",
    events: [index === 0 ? start : { kind: "rule", target: `s${index}` }],
    wait,
    then: chosen(then),
  }));
}

/** A rule can only wait for another rule of the script. A rule that waits for nothing is left out. */
function ownRules({ rules }: Script): ScriptRule[] {
  const ids = new Set(rules.map(({ id }) => id));
  const written = rules.map((rule) => ({
    ...rule,
    events: rule.events.filter((event) => isEventSet(event) && (event.kind !== "rule" || (ids.has(event.target) && event.target !== rule.id))),
    then: chosen(rule.then),
  }));
  return written.filter(({ events }) => events.length > 0);
}

function lanesRules({ when, events, rows }: ScriptLanes): ScriptRule[] {
  const set = events.filter((event) => isEventSet(event) && event.kind !== "rule");
  if (set.length === 0) {
    return [];
  }
  return [{ id: EVENTS_RULE, when, events: set, wait: 0, then: [] }, ...rows.flatMap((cards, index) => rowRules(cards, `l${index + 1}`))];
}

function rowRules(cards: readonly ScriptCard[], name: string): ScriptRule[] {
  return partsOf(cards).map(({ wait, then }, index) => ({
    id: `${name}.${index + 1}`,
    when: "all",
    events: [{ kind: "rule", target: index === 0 ? EVENTS_RULE : `${name}.${index}` }],
    wait: Math.min(wait, SCRIPT_WAIT_MAX),
    then,
  }));
}

/** Cuts a row at its waits. A part has a wait, then the actions that come after it. */
function partsOf(cards: readonly ScriptCard[]): { readonly wait: number; readonly then: readonly ScriptAction[] }[] {
  let last: { wait: number; then: ScriptAction[] } = { wait: 0, then: [] };
  const parts = [last];
  for (const card of cards) {
    if (card.kind !== "wait") {
      last.then.push(...chosen(cardActions(card)));
    } else if (last.then.length === 0) {
      last.wait += card.seconds;
    } else {
      last = { wait: card.seconds, then: [] };
      parts.push(last);
    }
  }
  return parts.filter(({ wait, then }) => wait > 0 || then.length > 0);
}

/** Whether a rule waits for no other rule. */
export function startsScript({ events }: ScriptRule): boolean {
  return events.length > 0 && events.every(({ kind }) => kind !== "rule");
}

/** The rule that starts the script. When there is none, the script never plays. */
export function startRuleOf(script: Script): ScriptRule | undefined {
  return scriptRules(script).find(startsScript);
}

/**
 * The same rule, for the page of a script in the form of rules. It is there even while the user has not chosen the
 * target of its events.
 */
export function startRowOf(script: Script): string | undefined {
  return (startRuleOf(script) ?? script.rules.find(startsScript))?.id;
}

/**
 * The rule that plays last. The scripts that wait for this one wait for it. In rows, it is the last rule of the first
 * row, or the one of the events when this row is empty. Null when the script never plays.
 */
export function scriptEndRule(script: Script): string | null {
  const rules = scriptRules(script);
  const last = script.form === "lanes" ? (rules.findLast(({ id }) => id.startsWith("l1.")) ?? rules[0]) : rules.at(-1);
  return last?.id ?? null;
}
