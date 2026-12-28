/**
 * What the scripts do: each action is a link of an element that reads the switch of a rule.
 */

import { readsSwitch, writesSwitch } from "../../../../core/bnzon/writtenValues.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ScriptActionKind } from "../../scripts/scriptTypes.ts";
import { gate, keptSwitch } from "./gates.ts";
import { secondLineLink } from "./playedScenes.ts";
import { presenceSwitch } from "./playerZones.ts";
import { ruleSwitch } from "./ruleSwitches.ts";
import type { ScriptDraft, SwitchRef } from "./scriptDraft.ts";
import type { ScriptRun } from "./scriptRun.ts";
import { canDo, type ScriptTarget } from "./scriptTarget.ts";
import { addBattle, wakeWith } from "./watchers.ts";

/** The link of each action. A switch that the save keeps has its own links. */
const ACTION_LINKS: Readonly<Record<ScriptActionKind, (isSaved: boolean, hasSceneOnce: boolean) => string>> = {
  appear: (isSaved) => (isSaved ? "SwitchSaveAppear" : "SwitchAppear"),
  disappear: (isSaved) => (isSaved ? "SwitchSaveKill" : "SwitchKill"),
  break: () => "SwitchBreakFromSwitch",
  nextLine: secondLineLink,
};

/** An action on an element, with the switches of all the rules that do it. */
interface PlannedAction {
  readonly kind: ScriptActionKind;
  readonly target: ScriptTarget;
  /** The place of the first script that does it. */
  readonly at: Vector3;
  readonly doneBy: SwitchRef[];
}

/** The actions of the scripts, by element and kind. */
export type PlannedActions = ReadonlyMap<string, PlannedAction>;

export const actionKey = (seed: string, kind: ScriptActionKind): string => `${seed}/${kind}`;

/** Makes the switch of every rule, and gathers what the rules do. */
export function plannedActions(run: ScriptRun): PlannedActions {
  const actions = new Map<string, PlannedAction>();
  for (const script of run.scripts) {
    for (const rule of script.rules) {
      const played = ruleSwitch(run, script, rule.id);
      for (const { kind, target: id } of played === null ? [] : rule.then) {
        const target = run.targetOf(id);
        if (played !== null && canDo(kind, target)) {
          plan(actions, { kind, target, at: script.block.position, doneBy: [] }, played);
        }
      }
    }
  }
  return actions;
}

function plan(actions: Map<string, PlannedAction>, action: PlannedAction, played: SwitchRef): void {
  const key = actionKey(action.target.seed, action.kind);
  const planned = actions.get(key) ?? action;
  if (!planned.doneBy.some(({ seed }) => seed === played.seed)) {
    planned.doneBy.push(played);
  }
  actions.set(key, planned);
}

/**
 * Makes the watchers of the enemies that a script brings, when no script waits for their end. Enemies that come with
 * the same switches share one watcher, as in the game.
 */
export function addBattles(run: ScriptRun, actions: PlannedActions): void {
  const { draft } = run;
  const together = new Map<string, { readonly enemies: ScriptTarget[]; readonly scriptPlace: Vector3 }>();
  for (const { kind, target, at, doneBy } of actions.values()) {
    if (kind !== "appear" || target.kind !== "enemy" || run.battles.has(target.seed)) {
      continue;
    }
    const switches = doneBy.map(({ seed }) => seed).join("|");
    const group = together.get(switches) ?? { enemies: [], scriptPlace: at };
    group.enemies.push(target);
    together.set(switches, group);
  }
  for (const { enemies, scriptPlace } of together.values()) {
    const seed = `script-action/${enemies[0]?.seed}/brings`;
    const names = enemies.map(({ label }) => label).join(", ");
    const beaten = draft.newSwitch({ seed: `${seed}/beaten`, saved: false, comment: `${names} beaten` });
    enemies.forEach((enemy) => run.battles.set(enemy.seed, seed));
    addBattle(draft, { seed, enemies, beaten, scriptPlace });
  }
}

/** Writes every action in the links of its element. */
export function addActionLinks(run: ScriptRun, actions: PlannedActions): void {
  const awake = new Set<string>();
  for (const action of actions.values()) {
    const battle = action.kind === "appear" ? run.battles.get(action.target.seed) : undefined;
    if (battle === undefined) {
      addActionLink(run, actions, action);
    } else if (!awake.has(battle)) {
      // The watcher brings the enemy. It needs its switch once, however many enemies it brings.
      awake.add(battle);
      wakeWith(run.draft, battle, joinedSwitch(run.draft, action));
    }
  }
}

function addActionLink(run: ScriptRun, actions: PlannedActions, action: PlannedAction): void {
  const { draft } = run;
  const { kind, target } = action;
  const comes = actions.get(actionKey(target.seed, "appear"));
  const leaves = actions.get(actionKey(target.seed, "disappear"));
  const comesAndLeaves = comes !== undefined && leaves !== undefined && !draft.breakable.has(target.seed) && !run.battles.has(target.seed);
  if (comesAndLeaves && kind === "appear") {
    addPresence(run, comes, leaves);
  } else if (comesAndLeaves && kind === "disappear") {
    // Already written with its "appear".
    return;
  } else {
    addPlainLink(draft, action);
  }
}

function addPlainLink(draft: ScriptDraft, action: PlannedAction): void {
  const { kind, target, at } = action;
  const joined = joinedSwitch(draft, action);
  // A Write block that breaks only appears with a switch that the save keeps.
  const needsSaved = kind === "appear" && draft.breakable.has(target.seed);
  const doneBy = needsSaved ? keptSwitch(draft, joined, { seed: `script-action/${target.seed}/appear-keep`, at, comment: `${target.label} appears` }) : joined;
  draft.addLink(target.seed, ACTION_LINKS[kind](doneBy.saved, draft.scenesOnce.has(target.seed)), readsSwitch(doneBy.seed));
  if (kind === "nextLine") {
    draft.nextLines.add(target.seed);
  }
  if (kind === "break" && doneBy.saved && !draft.hasLink(target.seed, "SwitchSaveBreakOn")) {
    // Broken for good: the block keeps its state in a switch of its own.
    const broken = draft.newSwitch({ seed: `${target.seed}/broken-saved`, saved: true, comment: `${target.label} broken (kept)` });
    draft.addLink(target.seed, "SwitchSaveBreakOn", writesSwitch(broken.seed));
  }
}

/**
 * An element that comes, then leaves. The game obeys only one of the two links, so the element gets a single one: it is
 * there while a switch is on. That switch is on when two areas are there: one comes with the element, and the other
 * leaves with it. The element must come before it leaves.
 */
function addPresence(run: ScriptRun, comes: PlannedAction, leaves: PlannedAction): void {
  const { draft } = run;
  const { target, at } = comes;
  const seed = `script-action/${target.seed}`;
  const cameByNow = presenceSwitch(run, {
    seed: `${seed}/appeared`,
    comment: `${target.label}, zone that appears with it`,
    does: "appears",
    turnedOnBy: joinedSwitch(draft, comes),
  });
  const notGoneYet = presenceSwitch(run, {
    seed: `${seed}/not-gone`,
    comment: `${target.label}, zone that leaves when it disappears`,
    does: "leaves",
    turnedOnBy: joinedSwitch(draft, leaves),
  });
  const isThere = gate(draft, "all", [cameByNow, notGoneYet], false, { seed: `${seed}/present`, at, comment: `${target.label} present` });
  // An area with a camera ignores the link that follows a switch both ways. Its "appear" link follows it both ways.
  draft.addLink(target.seed, target.camera === true ? "SwitchAppear" : "SwitchSyncAppearKill", readsSwitch(isThere.seed));
}

/** One switch for an action: the one of its rule, or a new one that is on once any of its rules has played. */
function joinedSwitch(draft: ScriptDraft, { kind, target, at, doneBy }: PlannedAction): SwitchRef {
  const [only] = doneBy;
  if (only !== undefined && doneBy.length === 1) {
    return only;
  }
  const isSaved = doneBy.some((played) => played.saved);
  return gate(draft, "any", doneBy, isSaved, { seed: `script-action/${target.seed}/${kind}`, at, comment: `${target.label} ${kind}` });
}
