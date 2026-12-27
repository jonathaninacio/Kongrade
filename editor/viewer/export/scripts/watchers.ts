/**
 * The watchers: objects of the game that watch enemies, or that wait for something to be gone, and then turn a switch
 * on.
 */

import { readsSwitch, writesSwitch, writtenInteger, type WrittenLink } from "../../../../core/bnzon/writtenValues.ts";
import { dataNumber } from "../../../../core/formats/numbers.ts";
import { type Vector3, vectorFrom } from "../../../../core/geometry/vector3.ts";
import { FRAMES_PER_SECOND } from "../../scripts/scriptTimes.ts";
import type { ScriptDraft, SwitchRef } from "./scriptDraft.ts";
import { BATTLE_MODEL, WATCHER_MODEL } from "./scriptObjects.ts";
import type { ScriptTarget } from "./scriptTarget.ts";

/** How long after an enemy is beaten the game says it, in seconds: the time that the game uses itself. */
const BEATEN_DELAY = 1 / 6;

/**
 * How far above the feet of its enemies a watcher stands, in metres. The camera then looks at a body, not at the
 * ground.
 */
const WATCHER_ABOVE = 1;

/** The names of two links in the game's own editor. The game's files have them, so they are copied as they are. */
const WATCHED_LABEL = "監視対象敵";
const WATCHED_GROUP_LABEL = "監視対象敵グループ1";

/** What a watcher waits for. */
interface Watch {
  readonly seed: string;
  /** The seed of the object that it watches. */
  readonly watched: string;
  /** How long after the object is gone the switch turns on, in seconds. */
  readonly delay: number;
  /** The switch that it turns on. */
  readonly turnsOn: SwitchRef;
  readonly at: Vector3;
  readonly comment: string;
  /** True when the object only exists in the link of the watcher: the game asks it for enemies. */
  readonly holds: boolean;
}

export function addWatcher(draft: ScriptDraft, watch: Watch): void {
  const set = {
    comment: `MOD: ${watch.comment}`,
    SwitchOnDelayStep: writtenInteger(Math.round(watch.delay * FRAMES_PER_SECOND)),
    "Links.WatchTargetEnemy": [watchedLink(watch.watched, WATCHED_LABEL)],
    "Links.SwitchDeadOn": writesSwitch(watch.turnsOn.seed),
  };
  draft.addObject(WATCHER_MODEL, watch.seed, watch.at, set, watch.holds ? { takes: [watch.watched] } : {});
}

/** Watches an enemy that is there from the start. */
export function watchEnemy(draft: ScriptDraft, seed: string, enemy: ScriptTarget, beaten: SwitchRef, at: Vector3): void {
  neverComesBack(draft, enemy);
  addWatcher(draft, { seed, watched: enemy.seed, delay: BEATEN_DELAY, turnsOn: beaten, at, comment: `watches ${enemy.label}`, holds: true });
}

/** Enemies that come together, and the watcher that brings them. */
interface Battle {
  readonly seed: string;
  readonly enemies: readonly ScriptTarget[];
  /** The switch that turns on once they are all beaten. */
  readonly beaten: SwitchRef;
  /** The place of the script. The watcher stands there when none of its enemies has a place. */
  readonly scriptPlace: Vector3;
}

/**
 * Makes a watcher that brings enemies, then waits until they are beaten. An enemy never gets its own "appear" link: the
 * game shows it from the start with that link.
 *
 * The watcher stands in the middle of its enemies. The camera of the game looks at the watcher when they come, so far
 * from them it would show nothing.
 */
export function addBattle(draft: ScriptDraft, { seed, enemies, beaten, scriptPlace }: Battle): void {
  enemies.forEach((enemy) => neverComesBack(draft, enemy));
  const names = enemies.map((enemy) => enemy.label).join(", ");
  const set = {
    comment: `MOD: brings ${names}, then watches ${enemies.length === 1 ? "it" : "them"}`,
    SwitchOnDelayStep: writtenInteger(Math.round(BEATEN_DELAY * FRAMES_PER_SECOND)),
    "Links.WatchTargetEnemyGroup1": enemies.map((enemy) => watchedLink(enemy.seed, WATCHED_GROUP_LABEL)),
    "Links.SwitchDeadOn": writesSwitch(beaten.seed),
  };
  draft.addObject(BATTLE_MODEL, seed, middleOf(enemies) ?? scriptPlace, set, { takes: enemies.map((enemy) => enemy.seed) });
}

/** Tells a watcher which switch makes its enemies come. */
export function wakeWith(draft: ScriptDraft, battle: string, ref: SwitchRef): void {
  draft.addLink(battle, ref.saved ? "SwitchSaveAppear" : "SwitchAppear", readsSwitch(ref.seed));
}

/** A watcher waits for the end of its enemies. If one of them came back, that end would never come. */
function neverComesBack(draft: ScriptDraft, enemy: ScriptTarget): void {
  if (enemy.comesBack === true) {
    draft.neverBack.add(enemy.seed);
  }
}

function watchedLink(seed: string, label: string): WrittenLink {
  return { $node: seed, LinkType: "Normal", LinkLabel: label };
}

/** The middle of some enemies, a little above their feet. */
function middleOf(enemies: readonly ScriptTarget[]): Vector3 | null {
  const places = enemies.flatMap(({ at }) => (at === undefined ? [] : [at]));
  if (places.length === 0) {
    return null;
  }
  const [x, y, z] = vectorFrom((axis) => dataNumber(places.reduce((sum, place) => sum + place[axis], 0) / places.length));
  return [x, y + WATCHER_ABOVE, z];
}
