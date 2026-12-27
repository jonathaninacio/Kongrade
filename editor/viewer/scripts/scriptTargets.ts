/**
 * The elements that the scripts of a mod use, and what the scripts do to them.
 */

import { DEFAULT_SCRIPT, isScriptBlock, type MaybeScript, scriptOf, scriptsAmong } from "./scriptBlock.ts";
import { cardActions, lanesOf } from "./scriptLanes.ts";
import { scriptRules } from "./scriptRules.ts";
import { isElementEvent, type Script, type ScriptAction, type ScriptActionKind, type ScriptEvent } from "./scriptTypes.ts";

/** Everything a script does, even when the user has not chosen its start yet. */
export function writtenActions(script: Script): ScriptAction[] {
  switch (script.form) {
    case "steps":
      return script.steps.flatMap(({ then }) => then);
    case "rules":
      return script.rules.flatMap(({ then }) => then);
    case "lanes":
      return lanesOf(script).rows.flat().flatMap(cardActions);
  }
}

/** Everything a script waits for. */
export function writtenEvents(script: Script): readonly ScriptEvent[] {
  switch (script.form) {
    case "steps":
      return script.start === null ? [] : [script.start];
    case "rules":
      return script.rules.flatMap(({ events }) => events);
    case "lanes":
      return lanesOf(script).events;
  }
}

/** The elements that a script uses once it plays. The Action mode draws a line to each of them. */
export function scriptTargets(script: Script): { readonly events: readonly string[]; readonly actions: readonly string[] } {
  const rules = scriptRules(script);
  const events = rules.flatMap((rule) => rule.events).filter(isElementEvent);
  const actions = rules.flatMap((rule) => rule.then);
  return { events: targetsOf(events), actions: targetsOf(actions) };
}

function targetsOf(items: readonly { readonly target: string }[]): string[] {
  return [...new Set(items.map(({ target }) => target))];
}

/**
 * The elements that a "replace" card puts at the place of another one, with the id of this other one. When two cards
 * disagree, the first one is right.
 */
export function replacedPlaces(placements: readonly MaybeScript[]): Map<string, string> {
  const cards = scriptsAmong(placements).flatMap((script) => (script.form === "lanes" ? lanesOf(script).rows.flat() : []));
  const places = new Map<string, string>();
  for (const card of cards) {
    if (card.kind === "replace" && card.place && card.from !== "" && card.to !== "" && card.from !== card.to && !places.has(card.to)) {
      places.set(card.to, card.from);
    }
  }
  return places;
}

/**
 * The elements that the scripts make appear, and also make disappear. The game cannot do both: what a switch brought
 * never goes away.
 */
export function appearingThenDisappearing(placements: readonly MaybeScript[]): string[] {
  const actions = scriptsAmong(placements).flatMap(scriptRules).flatMap(({ then }) => then);
  const targetsOfKind = (kind: ScriptActionKind): string[] => targetsOf(actions.filter((action) => action.kind === kind));
  const disappearing = new Set(targetsOfKind("disappear"));
  return targetsOfKind("appear").filter((id) => disappearing.has(id));
}

/** The elements that are not there at first, because a script makes them appear. */
export function appearingTargets(placements: readonly MaybeScript[]): Set<string> {
  const actions = scriptsAmong(placements).flatMap(writtenActions);
  return new Set(actions.filter(({ kind }) => kind === "appear").map(({ target }) => target));
}

/** The Script blocks that do something to an element. */
export function scriptsActingOn<Placement extends MaybeScript>(placements: readonly Placement[], target: string, kind: ScriptActionKind): Placement[] {
  return placements.filter((placement) =>
    isScriptBlock(placement) && writtenActions(scriptOf(placement)).some((action) => action.kind === kind && action.target === target));
}

/** A new script that does something to an element. The user still has to choose what starts it. */
export function scriptDoing(kind: ScriptActionKind, target: string): Script {
  return { ...DEFAULT_SCRIPT, steps: [{ wait: 0, then: [{ kind, target }] }] };
}
