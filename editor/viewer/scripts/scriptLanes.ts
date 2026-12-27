/**
 * Turns a script into the rows of cards that the Script page shows. A script in another form takes the form of rows
 * when the user changes it on this page.
 */

import { DEFAULT_LANES, type Script, type ScriptAction, type ScriptCard, type ScriptLanes, type ScriptRule } from "./scriptTypes.ts";

export function lanesOf({ lanes }: Script): ScriptLanes {
  return lanes ?? DEFAULT_LANES;
}

/** The rows that the page shows. Null for a script of several rules: the page shows one row for each. */
export function shownLanes(script: Script): ScriptLanes | null {
  switch (script.form) {
    case "steps":
      return stepsAsLanes(script);
    case "rules":
      return rulesAsLanes(script);
    case "lanes":
      return lanesOf(script);
  }
}

/** The start of the script, then all its steps in one row. */
function stepsAsLanes({ start, steps }: Script): ScriptLanes {
  return { when: "all", events: start === null ? [] : [start], rows: [steps.flatMap(cardsOf)] };
}

function rulesAsLanes({ rules }: Script): ScriptLanes | null {
  const [rule, ...more] = rules;
  if (rule === undefined) {
    return DEFAULT_LANES;
  }
  if (more.length > 0 || rule.events.some(({ kind }) => kind === "rule")) {
    return null;
  }
  return { when: rule.when, events: rule.events, rows: [cardsOf(rule)] };
}

/** The cards of a rule or of a step: its wait, then its actions. */
export function cardsOf({ wait, then }: Pick<ScriptRule, "wait" | "then">): ScriptCard[] {
  return wait > 0 ? [{ kind: "wait", seconds: wait }, ...then] : [...then];
}

/** The rule with these cards. A rule only waits once, so only the first wait counts. */
export function withRuleCards(rule: ScriptRule, cards: readonly ScriptCard[]): ScriptRule {
  const wait = cards.find((card) => card.kind === "wait");
  const then = cards.filter((card) => card.kind !== "wait" && card.kind !== "replace");
  return { ...rule, wait: wait?.seconds ?? 0, then };
}

/** What a card does. */
export function cardActions(card: ScriptCard): ScriptAction[] {
  switch (card.kind) {
    case "wait":
      return [];
    case "replace":
      return [
        { kind: "disappear", target: card.from },
        { kind: "appear", target: card.to },
      ];
    default:
      return [card];
  }
}

/** The rules without one of them. No other rule waits for it any more. */
export function withoutRule(rules: readonly ScriptRule[], index: number): ScriptRule[] {
  const gone = rules[index]?.id;
  return rules.toSpliced(index, 1).map((rule) => ({ ...rule, events: rule.events.filter(({ kind, target }) => kind !== "rule" || target !== gone) }));
}

export function isEmptyRule({ events, wait, then }: ScriptRule): boolean {
  return events.length === 0 && wait === 0 && then.length === 0;
}
