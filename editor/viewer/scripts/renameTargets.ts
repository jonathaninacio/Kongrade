/**
 * Changes the elements that a script uses: some blocks are now one block, or the script is a copy.
 */

import { cardActions } from "./scriptLanes.ts";
import { isElementEvent, type Script, type ScriptAction, type ScriptCard, type ScriptEvent } from "./scriptTypes.ts";

/** Gives the new id of an element or of a script. */
type NewId = (id: string) => string;

interface NewIds {
  readonly element: NewId;
  readonly script: NewId;
}

/** The script with new ids for some of its elements. A script that uses none of them stays the same object. */
export function withScriptTargets(script: Script, renamed: ReadonlyMap<string, string>): Script {
  const isRenamed = usedElements(script).some((id) => (renamed.get(id) ?? id) !== id);
  return isRenamed ? withNewIds(script, { element: (id) => renamed.get(id) ?? id, script: (id) => id }) : script;
}

/**
 * The script of a copy. `newId` answers for all that the script names: its elements, the other scripts and its Camera.
 * An empty answer means that the user has to choose again.
 */
export function withEachScriptTarget(script: Script, newId: NewId): Script {
  const answer = (id: string): string => (id === "" ? "" : newId(id));
  const made = withNewIds(script, { element: answer, script: answer });
  return made.camera === undefined ? made : { ...made, camera: { ...made.camera, camera: answer(made.camera.camera) } };
}

export function usesElement(script: Script, id: string): boolean {
  return usedElements(script).includes(id);
}

/** The elements that the script names in all its forms. */
function usedElements({ start, steps, rules, lanes }: Script): string[] {
  const events = [...(start === null ? [] : [start]), ...rules.flatMap((rule) => rule.events), ...(lanes?.events ?? [])];
  const actions = [...[...steps, ...rules].flatMap(({ then }) => then), ...(lanes?.rows.flat().flatMap(cardActions) ?? [])];
  return [...events.filter(isElementEvent), ...actions].map(({ target }) => target);
}

/** What the script would then do twice is only done once. */
function withNewIds(script: Script, ids: NewIds): Script {
  const eventsOf = (events: readonly ScriptEvent[]): ScriptEvent[] => once(events.map((event) => withNewEvent(event, ids)));
  const actionsOf = (actions: readonly ScriptAction[]): ScriptAction[] => once(actions.map((action) => ({ ...action, target: ids.element(action.target) })));
  const cardsOf = (cards: readonly ScriptCard[]): ScriptCard[] => once(cards.map((card) => withNewCard(card, ids)));
  const changed: Script = {
    ...script,
    start: script.start === null ? null : withNewEvent(script.start, ids),
    steps: script.steps.map((step) => ({ ...step, then: actionsOf(step.then) })),
    rules: script.rules.map((rule) => ({ ...rule, events: eventsOf(rule.events), then: actionsOf(rule.then) })),
  };
  const { lanes } = script;
  return lanes === undefined ? changed : { ...changed, lanes: { ...lanes, events: eventsOf(lanes.events), rows: lanes.rows.map(cardsOf) } };
}

function withNewEvent(event: ScriptEvent, ids: NewIds): ScriptEvent {
  if (event.kind === "script") {
    return { ...event, target: ids.script(event.target) };
  }
  return isElementEvent(event) ? { ...event, target: ids.element(event.target) } : event;
}

function withNewCard(card: ScriptCard, ids: NewIds): ScriptCard {
  switch (card.kind) {
    case "wait":
      return card;
    case "replace":
      return { ...card, from: ids.element(card.from), to: ids.element(card.to) };
    default:
      return { ...card, target: ids.element(card.target) };
  }
}

/**
 * The items without the ones that come twice. Two waits are not a mistake, nor are two items that the user has not
 * chosen yet.
 */
function once<Item extends ScriptEvent | ScriptCard>(items: readonly Item[]): Item[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const written = JSON.stringify(item);
    const isKept = !seen.has(written) || item.kind === "wait" || ("target" in item && item.target === "");
    seen.add(written);
    return isKept;
  });
}
