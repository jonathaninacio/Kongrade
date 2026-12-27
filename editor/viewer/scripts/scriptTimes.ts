/**
 * When things happen in a script, in seconds after its start.
 */

import { scriptRules, startsScript } from "./scriptRules.ts";
import type { Script, ScriptCard, ScriptRule } from "./scriptTypes.ts";

/** The game counts its waits in frames. */
export const FRAMES_PER_SECOND = 60;

/** When each rule plays, by id. A rule that also waits for something else has no known time, so it is not there. */
export function ruleTimes(script: Script): Map<string, number> {
  const rules = scriptRules(script);
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const start = rules.find(startsScript);
  // `path` holds the rules that wait for this one. Two rules can wait for each other: then none of them has a time.
  const timeOf = (rule: ScriptRule, path: readonly string[]): number | undefined => {
    if (rule === start) {
      return rule.wait;
    }
    const times = rule.events.map(({ kind, target }) => {
      const other = kind === "rule" && !path.includes(target) ? byId.get(target) : undefined;
      return other === undefined ? undefined : timeOf(other, [...path, rule.id]);
    });
    const ready = readyTime(times, rule);
    return ready === undefined ? undefined : ready + rule.wait;
  };
  return new Map(
    rules.flatMap((rule) => {
      const time = timeOf(rule, []);
      return time === undefined ? [] : [[rule.id, time]];
    }),
  );
}

/** When a rule has what it waits for: all its events, or the first of them. */
function readyTime(times: readonly (number | undefined)[], { when }: ScriptRule): number | undefined {
  const known = times.filter((time) => time !== undefined);
  if (known.length === 0 || (when === "all" && known.length < times.length)) {
    return undefined;
  }
  return when === "all" ? Math.max(...known) : Math.min(...known);
}

/** How long a script takes, until the last thing that it does. */
export function scriptSeconds(script: Script): number {
  return Math.max(0, ...ruleTimes(script).values());
}

/** When each card of a row plays. */
export function cardTimes(cards: readonly ScriptCard[]): number[] {
  let time = 0;
  return cards.map((card) => {
    const start = time;
    time += card.kind === "wait" ? card.seconds : 0;
    return start;
  });
}
