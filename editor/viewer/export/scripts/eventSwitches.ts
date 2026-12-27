/**
 * The switches of the events: each event that a script waits for turns a switch on.
 */

import { writesSwitch } from "../../../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ElementEventKind } from "../../scripts/scriptTypes.ts";
import { atLeast, gate } from "./gates.ts";
import type { SwitchRef } from "./scriptDraft.ts";
import { eventKey, type ScriptRun } from "./scriptRun.ts";
import { canWaitFor, type ScriptTarget } from "./scriptTarget.ts";
import { addBattle, watchEnemy } from "./watchers.ts";

/** How the comment of a switch names its event. */
const EVENT_WORDS: Readonly<Record<ElementEventKind, string>> = {
  taken: "taken",
  entered: "entered",
  beaten: "beaten",
  broken: "broken",
  objectBroken: "broken",
  talked: "conversation ended",
};

/** An event of an element, as the script that waits for it names it. */
interface ElementEvent {
  readonly kind: ElementEventKind;
  readonly id: string;
  /** The place of the script. */
  readonly scriptPlace: Vector3;
}

/** The switch that an event turns on. Null when the element is gone, or when this event never happens to it. */
export function eventSwitch(run: ScriptRun, event: ElementEvent): SwitchRef | null {
  const { kind, id } = event;
  const target = run.targetOf(id);
  if (!canWaitFor(kind, target)) {
    return null;
  }
  const seed = `script-event/${kind}/${id}`;
  const known = run.draft.switchOf(seed);
  if (known !== undefined) {
    return known;
  }
  const banana = kind === "taken" ? (target.gives ?? target.seed) : undefined;
  const saved = run.savedEvents.has(eventKey(kind, id));
  const turnsOn = run.draft.newSwitch({ seed, saved, comment: `${target.label} ${EVENT_WORDS[kind]}`, banana });
  turnOnWhen(run, event, target, turnsOn);
  return turnsOn;
}

/** Makes the event of an element turn a switch on. Each kind of event has its own link in the game. */
function turnOnWhen(run: ScriptRun, event: ElementEvent, target: ScriptTarget, turnsOn: SwitchRef): void {
  const { draft } = run;
  const value = writesSwitch(turnsOn.seed);
  switch (event.kind) {
    case "taken":
      draft.addLink(target.gives ?? target.seed, "SwitchDeadOn", value);
      break;
    case "entered":
      draft.addLink(target.seed, "SwitchAreaOn", value);
      break;
    case "broken":
      draft.breakable.add(target.seed);
      draft.addLink(target.seed, turnsOn.saved ? "SwitchSaveBreakOn" : "SwitchBreakOn", value);
      break;
    case "objectBroken":
      draft.addLink(target.seed, "SwitchDeadOn", value);
      break;
    case "talked":
      draft.addLink(target.seed, "SwitchEventEndOn", value);
      break;
    case "beaten":
      turnOnWhenBeaten(run, event, target, turnsOn);
      break;
  }
}

function turnOnWhenBeaten(run: ScriptRun, { id, scriptPlace }: ElementEvent, enemy: ScriptTarget, beaten: SwitchRef): void {
  const { draft } = run;
  const seed = `${beaten.seed}/watcher`;
  const isBrought = run.appearing.has(id);
  if (isBrought && run.leaving.has(id)) {
    // A watcher only brings its enemies. One that must also leave has links of its own.
    draft.addLink(enemy.seed, "SwitchDeadOn", writesSwitch(beaten.seed));
  } else if (isBrought) {
    run.battles.set(enemy.seed, seed);
    addBattle(draft, { seed, enemies: [enemy], beaten, scriptPlace });
  } else {
    watchEnemy(draft, seed, enemy, beaten, scriptPlace);
  }
}

/**
 * The switch that turns on once some of the bananas of the mod are taken, in any order. Without a count, or with one
 * that is too high, it waits for all of them. Null when the mod has no banana.
 *
 * The game counts nothing for a mod, so gates do it.
 */
export function bananasSwitch(run: ScriptRun, count: number | undefined, at: Vector3): SwitchRef | null {
  const taken = run.bananas.map((id) => eventSwitch(run, { kind: "taken", id, scriptPlace: at })).filter((ref) => ref !== null);
  if (taken.length === 0) {
    return null;
  }
  const wanted = Math.min(count ?? taken.length, taken.length);
  const known = run.bananaCounts.get(wanted);
  if (known !== undefined) {
    return known;
  }
  const made = countSwitch(run, wanted, taken, at);
  run.bananaCounts.set(wanted, made);
  return made;
}

function countSwitch({ draft }: ScriptRun, wanted: number, taken: readonly SwitchRef[], at: Vector3): SwitchRef {
  const [only] = taken;
  if (only !== undefined && taken.length === 1) {
    return only;
  }
  const place = { seed: `script-event/bananas/${wanted}`, at, comment: `${wanted} of the ${taken.length} bananas taken` };
  if (wanted === 1) {
    return gate(draft, "any", taken, true, place);
  }
  return wanted === taken.length ? gate(draft, "all", taken, true, place) : atLeast(draft, wanted, taken, place);
}
