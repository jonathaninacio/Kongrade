/**
 * The Script blocks at export (editor/viewer/scriptBlock.ts): the switches, logic objects and timers they need, and the
 * links of the copies they listen to or act on. Every way of doing it comes from the game, or was tested in it:
 *   - a banana taken turns a switch on (`SwitchDeadOn`); saved, the switch uses the banana's "in the collection" case
 *     (`savedAs.bananaCollected`: kept at a change of stratum, which its own case is not); a Write block broken too (`SwitchBreakOn`, saved:
 *     `SwitchSaveBreakOn`), an NPC's conversation ended too (`SwitchEventEndOn`, a plain switch only);
 *   - several bananas ("bananas"): the game counts nothing for a mod, so gates do: all of them, a chain of ANDs (proven
 *     in game); one of them, a chain of ORs; some, "at least j of the first i" from "at least j of the first
 *     i - 1", or "at least j - 1" of them and banana i. Every switch is saved: the game's gates with saved inputs have a
 *     saved output, always (read in its maps, 2026-12-22);
 *   - DK enters a Trigger area: the area (modExport.ts: a copy of the game's SwitchOnArea) turns `SwitchAreaOn` on, a
 *     plain switch, as 378 of the game's 386;
 *   - an object of the game broken (its decor): `SwitchDeadOn`, a plain switch (the game's own link);
 *   - an enemy beaten: a copy of the game's AllDeadWatcher holding the enemy in its `WatchTargetEnemy` link, as the game
 *     watches its enemies: in that link only, never placed too (`takes`), and never coming back once beaten (`neverBack`:
 *     its `RecoverType`, "Never" on every enemy the game's watchers hold, "Far" on most of the others). An enemy a script
 *     makes appear: always a copy of the game's ContinuousBattleWatcher holds it, that the "appear" switch wakes; it brings the
 *     enemy 2 s later, the camera on it, then tells it is beaten (LakeTrialStage does exactly this). Never its own "appear" link:
 *     a Gororo stayed in sight from the start with it (seen in game; none of the game's 63 has one). Several
 *     that one switch brings, no script waiting for their end, share a watcher, as in the game. Only the enemies the
 *     game brings this way (`BROUGHT_ENEMIES`): a Hopper left its rock in sight from the start. One that also disappears by a script
 *     has its own `SwitchKill` and `SwitchDeadOn`, which the game gives to few of its enemies (Zain, BattanWall, Kageski);
 *   - several events: a copy of the game's SwitchAnd / SwitchOr (plain inputs A to F, saved ones G and H; output
 *     `OutputSwitch[Save]On`); one plain switch kept for good: an AND with one input;
 *   - a wait: a copy of the game's AllDeadWatcher that turns its switch on `SwitchOnDelayStep` frames after what it
 *     watches is gone: an invisible wall (TransparentWall, 1 m, 30 m under the Script block) taken away by the switch
 *     (`SwitchSaveKill` / `SwitchKill`). Nothing shows in game;
 *   - actions: `SwitchSaveAppear` / `SwitchAppear`, `SwitchSaveKill` / `SwitchKill`, `SwitchBreakFromSwitch` (the Write
 *     block takes the actor of a game piece that breaks), `SwitchEventChangeSave` / `SwitchEventChange`.
 *     Several switches on one link of one copy: an OR first. A piece that breaks ignores a plain `SwitchAppear`
 *     (seen in game): it gets a saved switch;
 *   - "After" another Script block: that block's end switch (`scriptEndRule`) read as an input.
 *   - a copy a script makes appear AND disappear: one link only, `SwitchSyncAppearKill` (present while its switch is on),
 *     on an AND of two giant `SwitchKeepOnArea` zones (on while the player is inside): the first appears with the
 *     "appear" switch, the second leaves with the "disappear" switch. An object obeys one appear/disappear link only
 *     (in game, a camera zone with both was there from the start); this is the montage
 *     proven on NPCs (seen in game). It assumes the appearing comes first. A camera area ignores the
 *     sync link (seen in game; no camera area of the game has one): it reads the same AND through `SwitchAppear`, as
 *     the game's minecart cameras read a switch that turns on, then off (proven).
 *   - a script's camera (`camera`, when no NPC's conversation shows it: editor/viewer/scriptCamera.ts): a copy of a fixed
 *     camera zone of the game as large as the mod, so that DK is always inside, there from the script's start for its
 *     time (the same montage).
 * Plain data in and out: the export (modExport.ts) puts the operations in the patch.
 */

import { scriptEndRule, scriptOf, scriptRules, startRuleOf, type Script, type ScriptActionKind, type ScriptEventKind, type ScriptRule } from "./scriptBlock.ts";
import type { SceneForGame } from "./scriptCamera.ts";
import { dataNumber } from "../../core/formats/numbers.ts";
import { PLAIN_SWITCH_MODEL, SAVED_SWITCH_MODEL, SWITCH_AND_MODEL } from "./switchLinks.ts";

type Vec3 = readonly [number, number, number];

/** The game's SwitchOr copied for an OR (Fort, saved inputs G and H, removed). */
export const SWITCH_OR_MODEL = { map: "FortLevelStage", list: "ObjectList", id: "89ad71c0-23fd-400d-b879-83df49060354", remove: ["Links.InputSwitchSaveG", "Links.InputSwitchSaveH"], preload: "Pack/Actor/SwitchOr.pack" } as const;
/** The timer: the desert tutorial's AllDeadWatcher, its own links removed. */
export const WATCHER_MODEL = { map: "DesertTutorialStage", list: "ObjectList", id: "00680f74-3347-4b2e-a0f5-0476ef56b2d0", remove: ["Links.WatchTargetEnemy", "Links.SwitchDeadOn"], preload: "Pack/Actor/AllDeadWatcher.pack" } as const;
/** The watcher that makes its enemies appear when its switch turns on: one of the Lagoon trial's, its own links removed. */
export const BATTLE_MODEL = {
  map: "LakeTrialStage",
  list: "ObjectList",
  id: "fef4d597-a973-4e85-ba59-9a2b712f7f92",
  remove: ["Links.WatchTargetEnemyGroup1", "Links.SwitchAppear", "Links.SwitchDeadOn"],
  preload: "Pack/Actor/ContinuousBattleWatcher.pack",
} as const;
/** The timer's invisible wall: a TransparentWall of the Lagoon (collision only), 1 m, under the Script block. */
export const TIMER_WALL_MODEL = { map: "LakeLevelStage", list: "ObjectList", id: "70c1f804-a0b9-40fc-83bc-34c737f505c8", preload: "Pack/Actor/TransparentWall.pack" } as const;
/** How far under the Script block the timer's wall goes (out of the way of the player). */
export const TIMER_WALL_DEPTH = 30;
/** A piece that breaks on a switch: IntervalLevelFragmentParts00 of the Melt desert. */
export const BREAK_MODEL = { map: "IntervalDesertMeltStage", objectId: "a85f569d-b240-40f2-b23d-c2f3ab4b15c2" } as const;
/** The settings a Write block that breaks gets with that actor (broken by a switch only, our materials kept). */
export const BREAK_SETTINGS: Readonly<Record<string, unknown>> = {
  TriggerType: { $i32: -1 },
  FragmentNum: { $i32: 4 },
  FragmentSize: { $i32: 1 },
  MaterialType: "Invalid",
};
/** A zone on while the player is inside it: the Lagoon's SwitchKeepOnArea (AreaCubeCenter, 10 m at scale 1). */
export const KEEP_ON_AREA_MODEL = { map: "LakeLevelStage", list: "AreaList", id: "489d062f-fb81-42ce-b5a5-7221769ebafa", remove: ["Links.SwitchAreaOn"] } as const;
/** A zone whose fixed camera shows while the player is inside: the Lagoon's ForceCameraArea (AreaCubeCenter, 10 m at scale 1). */
export const CAMERA_ZONE_MODEL = { map: "LakeLevelStage", list: "AreaList", id: "8b4422c5-6541-4693-8f5f-c80a8e223adf" } as const;
/** How long its camera takes to arrive, in frames: the slower of the game's two usual times (the model's own, 15, looked sudden). */
export const CAMERA_ZONE_ARRIVAL = 30;
/** The game counts a wait in frames. */
export const FRAMES_PER_SECOND = 60;
/** How long after an enemy is beaten its watcher tells it, in frames: the game's usual setting. */
const BEATEN_DELAY = 10;

/**
 * What a copy is to the scripts: a banana, a Write block, an NPC, an NPC that gives a banana ("giver": it appears and
 * disappears as an NPC, but its lines are its own, never the next line of a script), an enemy, an enemy that can only be
 * there from the start ("placedEnemy": a script never makes it appear), an object of the game that breaks, a Trigger area
 * (never an object to show or hide), another copy.
 */
export type ScriptTargetKind = "banana" | "solid" | "npc" | "giver" | "enemy" | "placedEnemy" | "breakable" | "area" | "copy";

const SHOWN_KINDS: readonly ScriptTargetKind[] = ["banana", "solid", "npc", "giver", "enemy", "breakable", "copy"];
/** What each kind of event or action can name (the window's menus, the AI's tools and the export). */
export const SCRIPT_WANTED: Readonly<Record<Exclude<ScriptEventKind | ScriptActionKind, "bananas" | "rule" | "script">, readonly ScriptTargetKind[]>> = {
  taken: ["banana"],
  entered: ["area"],
  beaten: ["enemy", "placedEnemy"],
  broken: ["solid"],
  objectBroken: ["breakable"],
  talked: ["npc"],
  break: ["solid"],
  nextLine: ["npc"],
  appear: SHOWN_KINDS,
  disappear: [...SHOWN_KINDS, "placedEnemy"],
};

/**
 * The classes of the game's enemies a watcher can hold: those the game waits for the end of (AllDeadWatcher,
 * ContinuousBattleWatcher, its battle rooms: read in its 234 maps, 2026-12-22). No boss: each has its own stage. No Marksman: DK cannot beat it (seen in game).
 */
const ENEMY_CLASSES: ReadonlySet<string> = new Set([
  "BattanWall", "Chaser", "Dangoro", "Debrischan", "Gororo", "Gush", "Hikariski", "Hopper", "Kaboom", "Kageski", "Klaptrap",
  "Landmine", "MiniShio", "Pettan", "RockBee", "Togemole", "Ueyowaida", "Zain", "ZainCart",
]);
/**
 * Those a switch brings in the game (a ContinuousBattleWatcher with a `SwitchAppear`: same reading). The others are only
 * ever there from the start: hidden by the same watcher, a Hopper left its rock head and foot standing where it would
 * come, and came on top of them (seen in game).
 */
const BROUGHT_ENEMIES: ReadonlySet<string> = new Set(["BattanWall", "Gororo", "Kaboom", "Klaptrap", "Pettan", "RockBee", "Zain"]);
/** Those that come back some time after they are beaten: the ones with a `RecoverType` in its maps (same reading). */
const RETURNING_ENEMIES: ReadonlySet<string> = new Set([
  "BattanWall", "Dangoro", "Debrischan", "Gororo", "Gush", "Hikariski", "Hopper", "Kaboom", "Kageski", "Pettan", "RockBee", "Togemole", "Zain",
]);
/** Whether an enemy of the game of this class comes back once beaten, unless told not to. */
export function comesBackOnceBeaten(className: string): boolean {
  return RETURNING_ENEMIES.has(className);
}
/**
 * The classes of its objects that break and turn a switch on then (`SwitchDeadOn` in its maps, same reading). Not its
 * crates and barrels (ThrowableItemBox): they never have that link in its maps, and do nothing with it (seen in game).
 */
const BREAKABLE_CLASSES: ReadonlySet<string> = new Set(["BlowBreakMapParts", "BreakMapParts", "CoverMapParts", "FruitObj", "LightShaftCover", "VoidPillar"]);

/** What a copied object of the game is to the scripts, by its class ("copy": nothing of its own happens to it). */
export function kindOfClass(className: string): "enemy" | "placedEnemy" | "breakable" | "copy" {
  if (ENEMY_CLASSES.has(className)) {
    return BROUGHT_ENEMIES.has(className) ? "enemy" : "placedEnemy";
  }
  return BREAKABLE_CLASSES.has(className) ? "breakable" : "copy";
}

export interface ScriptTarget {
  /** The idSeed of the operation that makes it. */
  readonly seed: string;
  readonly kind: ScriptTargetKind;
  readonly label: string;
  /** Where a copy stands (as a script's `position`): the camera that shows an enemy a script brings looks there. */
  readonly at?: Vec3;
  /** A camera area of the game (ForceCameraArea, CameraArea…): it takes no sync link (see the file's header). */
  readonly camera?: boolean;
  /** An NPC that gives a banana: the idSeed of that banana (absent: it holds one of the game's, whose switch is its own). */
  readonly gives?: string;
  /** An enemy that comes back some time after it is beaten (`comesBackOnceBeaten`). */
  readonly comesBack?: boolean;
}

/** How far above its enemies' feet their watcher stands: the height of a body, not of the ground. */
const WATCHER_ABOVE = 1;

/** The middle of enemies' places, a little above them; null without any. */
function middleOf(places: readonly Vec3[]): Vec3 | null {
  if (places.length === 0) {
    return null;
  }
  const mean = (axis: 0 | 1 | 2): number => Math.round((places.reduce((sum, place) => sum + place[axis], 0) / places.length) * 1000) / 1000;
  return [mean(0), mean(1) + WATCHER_ABOVE, mean(2)];
}

/** Whether a copy is one of the mod's bananas, for the event that counts them: placed, or given by an NPC. */
export function countsAsBanana(target: ScriptTarget | null): boolean {
  return target?.kind === "banana" || target?.gives !== undefined;
}

export interface ScriptBlockInput {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  readonly script?: Script;
  /** What the script shows while it plays, by a camera zone of its own (absent: nothing, or an NPC's conversation does). */
  readonly shows?: SceneForGame;
}

/** Where the player always is: the zones of an "appear then disappear" cover it (map frame, metres). */
export interface ScriptWorld {
  readonly center: Vec3;
  readonly size: Vec3;
}

export interface CompiledScripts {
  /** The switches to prepare first (copySwitch operations, without the map: the export adds it). */
  readonly switches: Record<string, unknown>[];
  /** The logic objects and timers (copyObject operations without map nor scenarios), in order. */
  readonly objects: Record<string, unknown>[];
  /** Links to add to the operation of each seed. */
  readonly links: ReadonlyMap<string, Record<string, object[]>>;
  /** The Write blocks (their seeds) that must break: they take `BREAK_MODEL` and `BREAK_SETTINGS`. */
  readonly breakable: ReadonlySet<string>;
  /** NPCs (their seeds) whose line after the switch a script changes. */
  readonly nextLines: ReadonlySet<string>;
  /** Enemies (their seeds) that a watcher holds and that would come back: their `RecoverType` becomes "Never". */
  readonly neverBack: ReadonlySet<string>;
  readonly preload: readonly string[];
}

/** What a script's camera zone is called among the targets, and the idSeed of its copy. */
const cameraZoneOf = (block: string): string => `script/${block}/camera-zone`;

/** The two rules that bring a script's camera zone from its start, for its time. */
function cameraRules(block: ScriptBlockInput, script: Script): ScriptRule[] {
  const start = startRuleOf(script);
  if (block.shows === undefined || start === undefined) {
    return [];
  }
  const target = cameraZoneOf(block.id);
  return [
    { id: "camera", when: start.when, events: start.events, wait: 0, then: [{ kind: "appear", target }] },
    { id: "camera-end", when: "all", events: [{ kind: "rule", target: "camera" }], wait: block.shows.seconds, then: [{ kind: "disappear", target }] },
  ];
}

interface SwitchRef {
  readonly seed: string;
  readonly saved: boolean;
}

const read = (ref: SwitchRef): object[] => [{ $node: ref.seed, LinkType: "Read" }];
const write = (ref: SwitchRef): object[] => [{ $node: ref.seed, LinkType: "Write" }];

const ACTION_LINKS: Readonly<Record<ScriptActionKind, (saved: boolean) => string>> = {
  appear: (saved) => (saved ? "SwitchSaveAppear" : "SwitchAppear"),
  disappear: (saved) => (saved ? "SwitchSaveKill" : "SwitchKill"),
  break: () => "SwitchBreakFromSwitch",
  nextLine: (saved) => (saved ? "SwitchEventChangeSave" : "SwitchEventChange"),
};

/**
 * Turns the Script blocks into switches, objects and links. `targetOf` gives what a placement id is (null: gone, or not
 * something a script can use: the event or action is left out). `relative` turns a map position into the patch's.
 * `bananas`: the placement ids of the mod's bananas (`countsAsBanana`), in its order, for the scripts that count them.
 */
export function compileScripts(
  blocks: readonly ScriptBlockInput[],
  targetOfCopy: (id: string) => ScriptTarget | null,
  relative: (at: Vec3) => Vec3,
  world: ScriptWorld = { center: [0, 0, 0], size: [1000, 1000, 1000] },
  bananas: readonly string[] = [],
): CompiledScripts {
  const switches: Record<string, unknown>[] = [];
  const objects: Record<string, unknown>[] = [];
  const links = new Map<string, Record<string, object[]>>();
  const breakable = new Set<string>();
  const nextLines = new Set<string>();
  const neverBack = new Set<string>();
  /** The watchers that make their enemy appear: the enemy's seed, then its watcher's, which gets the "appear" link. */
  const battles = new Map<string, string>();
  const preload = new Set<string>();
  const point = (at: Vec3): { X: number; Y: number; Z: number } => {
    const [x, y, z] = relative(at);
    return { X: x, Y: y, Z: z };
  };
  const addLink = (seed: string, name: string, value: object[]): void => {
    links.set(seed, { ...(links.get(seed) ?? {}), [`Links.${name}`]: value });
  };
  const made = new Map<string, SwitchRef>();
  /** `banana`: the idSeed of the banana whose "in the collection" case the saved switch uses. */
  const newSwitch = (seed: string, saved: boolean, comment: string, banana?: string): SwitchRef => {
    const known = made.get(seed);
    if (known !== undefined) {
      return known;
    }
    const model = saved ? SAVED_SWITCH_MODEL : PLAIN_SWITCH_MODEL;
    switches.push({
      operation: "copySwitch",
      fromMap: model.map,
      fromList: model.list,
      objectId: model.id,
      link: model.link,
      idSeed: seed,
      set: { comment: `MOD: ${comment}` },
      // Kept at a change of stratum (a banana's case is kept already): a rule on bananas taken in several visits plays.
      ...(saved ? (banana === undefined ? { saveData: true, saveKept: true } : { savedAs: { bananaCollected: banana } }) : {}),
    });
    const ref = { seed, saved };
    made.set(seed, ref);
    return ref;
  };
  /** A copy of the game's AND or OR: its inputs by the game's letters, its output a new switch. */
  const gate = (type: "all" | "any", inputs: readonly SwitchRef[], outSaved: boolean, seed: string, at: Vec3, comment: string): SwitchRef => {
    const model = type === "all" ? SWITCH_AND_MODEL : SWITCH_OR_MODEL;
    let saved = inputs.filter((input) => input.saved);
    let plain = inputs.filter((input) => !input.saved);
    let part = 0;
    // More than the game's letters: gates of gates (each takes two saved inputs, or six plain ones).
    while (saved.length > 2) {
      part++;
      saved = [gate(type, saved.slice(0, 2), true, `${seed}/part${part}`, at, comment), ...saved.slice(2)];
    }
    while (plain.length > 6) {
      part++;
      plain = [gate(type, plain.slice(0, 6), false, `${seed}/part${part}`, at, comment), ...plain.slice(6)];
    }
    const output = newSwitch(`${seed}/out`, outSaved, `${comment} (${type === "all" ? "AND" : "OR"})`);
    const set: Record<string, unknown> = { comment: `MOD: ${comment} (${type === "all" ? "AND" : "OR"})` };
    plain.forEach((input, index) => {
      set[`Links.InputSwitch${"ABCDEF"[index] ?? "A"}`] = read(input);
    });
    saved.forEach((input, index) => {
      set[`Links.InputSwitchSave${"GH"[index] ?? "G"}`] = read(input);
    });
    set[`Links.${outSaved ? "OutputSwitchSaveOn" : "OutputSwitchOn"}`] = write(output);
    objects.push({
      operation: "copyObject",
      fromMap: model.map,
      fromList: model.list,
      objectId: model.id,
      toList: model.list,
      idSeed: seed,
      remove: [...model.remove],
      moveTo: point(at),
      set,
    });
    preload.add(model.preload);
    return output;
  };
  /** A copy of the game's AllDeadWatcher: `ref` turns on `delay` frames after `watched` is gone (`takes`: it leaves the map's list). */
  const watch = (seed: string, watched: string, delay: number, ref: SwitchRef, at: Vec3, comment: string, takes: boolean): void => {
    objects.push({
      operation: "copyObject",
      fromMap: WATCHER_MODEL.map,
      fromList: WATCHER_MODEL.list,
      objectId: WATCHER_MODEL.id,
      toList: WATCHER_MODEL.list,
      idSeed: seed,
      remove: [...WATCHER_MODEL.remove],
      moveTo: point(at),
      ...(takes ? { takes: [watched] } : {}),
      set: {
        comment: `MOD: ${comment}`,
        SwitchOnDelayStep: { $i32: delay },
        "Links.WatchTargetEnemy": [{ $node: watched, LinkType: "Normal", LinkLabel: "監視対象敵" }],
        "Links.SwitchDeadOn": write(ref),
      },
    });
    preload.add(WATCHER_MODEL.preload);
  };
  /**
   * A copy of the game's ContinuousBattleWatcher holding enemies: a script's "appear" goes to it; `ref` turns on once they
   * are beaten. It stands in the middle of its enemies, not at the script's place (`script`): the game shows the player
   * where it stands when they come (in game, 2026-12-22 and 23: 12 m from its enemy the camera showed it, 48 and 67 m away
   * it showed nothing).
   */
  const battle = (seed: string, enemies: readonly ScriptTarget[], ref: SwitchRef, script: Vec3): void => {
    const at = middleOf(enemies.flatMap((enemy) => (enemy.at === undefined ? [] : [enemy.at]))) ?? script;
    for (const enemy of enemies) {
      battles.set(enemy.seed, seed);
      if (enemy.comesBack === true) {
        neverBack.add(enemy.seed);
      }
    }
    objects.push({
      operation: "copyObject",
      fromMap: BATTLE_MODEL.map,
      fromList: BATTLE_MODEL.list,
      objectId: BATTLE_MODEL.id,
      toList: BATTLE_MODEL.list,
      idSeed: seed,
      remove: [...BATTLE_MODEL.remove],
      moveTo: point(at),
      takes: enemies.map((enemy) => enemy.seed),
      set: {
        comment: `MOD: brings ${enemies.map((enemy) => enemy.label).join(", ")}, then watches ${enemies.length === 1 ? "it" : "them"}`,
        SwitchOnDelayStep: { $i32: BEATEN_DELAY },
        "Links.WatchTargetEnemyGroup1": enemies.map((enemy) => ({ $node: enemy.seed, LinkType: "Normal", LinkLabel: "監視対象敵グループ1" })),
        "Links.SwitchDeadOn": write(ref),
      },
    });
    preload.add(BATTLE_MODEL.preload);
  };
  /** A plain switch kept for good: an AND with one plain input and a saved output. */
  const keep = (input: SwitchRef, seed: string, at: Vec3, comment: string): SwitchRef => (input.saved ? input : gate("all", [input], true, seed, at, comment));

  // The events' switches: one per copy and kind, saved when a remembered script listens to it.
  const wantsSaved = new Map<string, boolean>();
  const scripts = blocks.map((block) => {
    const script = scriptOf(block);
    return { block, script, rules: [...scriptRules(script), ...cameraRules(block, script)] };
  });
  const zones = new Map(blocks.filter((block) => block.shows !== undefined).map((block) => [cameraZoneOf(block.id), block]));
  const targetOf = (id: string): ScriptTarget | null => {
    const zone = zones.get(id);
    return zone === undefined ? targetOfCopy(id) : { seed: id, kind: "copy", label: `${zone.label} camera`, camera: true };
  };
  for (const { script, rules } of scripts) {
    for (const rule of rules) {
      for (const event of rule.events) {
        if (event.kind === "taken" || event.kind === "broken") {
          const key = `${event.kind}:${event.target}`;
          wantsSaved.set(key, (wantsSaved.get(key) ?? false) || script.remembered);
        } else if (event.kind === "bananas") {
          // Counted over several visits, whatever the script's memory.
          bananas.forEach((id) => wantsSaved.set(`taken:${id}`, true));
        }
      }
    }
  }
  const canDo = (kind: ScriptActionKind, target: ScriptTarget | null): boolean => target !== null && SCRIPT_WANTED[kind].includes(target.kind);
  /** The copies a script makes appear (absent at first), and those one makes disappear. */
  const actedOn = (kind: ScriptActionKind): ReadonlySet<string> =>
    new Set(
      scripts.flatMap(({ rules }) => rules.flatMap((rule) => rule.then.filter((action) => action.kind === kind && canDo(kind, targetOf(action.target))).map((action) => action.target))),
    );
  const appearing = actedOn("appear");
  const leaving = actedOn("disappear");
  /** `at`: where the script is, for the object that watches an enemy. */
  const eventSwitch = (kind: Exclude<ScriptEventKind, "bananas" | "rule" | "script">, id: string, at: Vec3): SwitchRef | null => {
    const target = targetOf(id);
    if (target === null || !(SCRIPT_WANTED[kind].includes(target.kind) || (kind === "taken" && target.gives !== undefined))) {
      return null;
    }
    const saved = wantsSaved.get(`${kind}:${id}`) ?? false;
    const seed = `script-event/${kind}/${id}`;
    const known = made.get(seed);
    if (known !== undefined) {
      return known;
    }
    const words = { taken: "taken", entered: "entered", beaten: "beaten", broken: "broken", objectBroken: "broken", talked: "conversation ended" }[kind];
    const banana = kind === "taken" ? (target.gives ?? target.seed) : undefined;
    // A banana taken, remembered: the switch's saved case is the banana's "in the collection" case. A switch with its
    // own case is forgotten at a change of stratum (seen in game); the banana's case is kept.
    const ref = newSwitch(seed, saved, `${target.label} ${words}`, banana);
    if (banana !== undefined) {
      addLink(banana, "SwitchDeadOn", write(ref));
    } else if (kind === "broken") {
      breakable.add(target.seed);
      addLink(target.seed, saved ? "SwitchSaveBreakOn" : "SwitchBreakOn", write(ref));
    } else if (kind === "entered") {
      addLink(target.seed, "SwitchAreaOn", write(ref));
    } else if (kind === "objectBroken" || (kind === "beaten" && appearing.has(id) && leaving.has(id))) {
      addLink(target.seed, "SwitchDeadOn", write(ref));
    } else if (kind === "beaten") {
      if (target.comesBack === true) {
        neverBack.add(target.seed);
      }
      if (appearing.has(id)) {
        battle(`${seed}/watcher`, [target], ref, at);
      } else {
        watch(`${seed}/watcher`, target.seed, BEATEN_DELAY, ref, at, `watches ${target.label}`, true);
      }
    } else {
      addLink(target.seed, "SwitchEventEndOn", write(ref));
    }
    return ref;
  };
  /** The switch on once `count` of the mod's bananas are taken (absent, or more than there are: all). Null: no banana. */
  const counted = new Map<number, SwitchRef>();
  const bananasSwitch = (count: number | undefined, at: Vec3): SwitchRef | null => {
    const taken = bananas.map((id) => eventSwitch("taken", id, at)).filter((ref) => ref !== null);
    const [only] = taken;
    if (only === undefined) {
      return null;
    }
    const wanted = Math.min(count ?? taken.length, taken.length);
    const known = counted.get(wanted);
    if (known !== undefined) {
      return known;
    }
    const seed = `script-event/bananas/${wanted}`;
    const name = `${wanted} of the ${taken.length} bananas taken`;
    const ref =
      taken.length === 1 ? only : wanted === taken.length || wanted === 1 ? gate(wanted === 1 ? "any" : "all", taken, true, seed, at, name) : atLeast(wanted, taken, seed, at, name);
    counted.set(wanted, ref);
    return ref;
  };
  /** On once `wanted` of `inputs` (saved switches, more of them than `wanted`, itself 2 or more) are. */
  const atLeast = (wanted: number, inputs: readonly SwitchRef[], seed: string, at: Vec3, comment: string): SwitchRef => {
    // `sums.get(j)`: at least j of the inputs read so far (only those that can still lead to `wanted`).
    let sums = new Map<number, SwitchRef>();
    inputs.forEach((input, index) => {
      const first = index + 1;
      const next = new Map<number, SwitchRef>();
      for (let sum = Math.max(1, wanted - (inputs.length - first)); sum <= Math.min(first, wanted); sum++) {
        const before = sums.get(sum - 1);
        const withThis = before === undefined ? input : gate("all", [before, input], true, `${seed}/${first}-${sum}-and`, at, comment);
        const without = sums.get(sum);
        next.set(sum, without === undefined ? withThis : gate("any", [without, withThis], true, `${seed}/${first}-${sum}`, at, comment));
      }
      sums = next;
    });
    const result = sums.get(wanted);
    if (result === undefined) {
      throw new Error(`no switch for ${wanted} of ${inputs.length} bananas.`);
    }
    return result;
  };

  // Each rule's "played" switch (made once, the first time it is asked for: rules wait for other rules, of their own
  // script or, "After", of another one), then what it does.
  const actions = new Map<string, { kind: ScriptActionKind; target: ScriptTarget; at: Vec3; refs: SwitchRef[] }>();
  const blocksById = new Map(scripts.map((entry) => [entry.block.id, { ...entry, byId: new Map(entry.rules.map((rule): [string, ScriptRule] => [rule.id, rule])) }]));
  const played = new Map<string, SwitchRef | null>();
  const playedOf = (blockId: string, id: string, path: readonly string[]): SwitchRef | null => {
    const key = `${blockId}|${id}`;
    if (played.has(key)) {
      return played.get(key) ?? null;
    }
    const entry = blocksById.get(blockId);
    const rule = entry?.byId.get(id);
    if (entry === undefined || rule === undefined || path.includes(key)) {
      return null;
    }
    const { block, script } = entry;
    const at = block.position;
    const ruleSeed = `script/${block.id}/${id}`;
    const name = `${block.label} ${rule.id}`;
    const inputs = rule.events
      .map((event) => {
        if (event.kind === "rule") {
          return playedOf(blockId, event.target, [...path, key]);
        }
        if (event.kind === "script") {
          const other = blocksById.get(event.target);
          const end = other === undefined ? null : scriptEndRule(other.script);
          return other === undefined || end === null ? null : playedOf(event.target, end, [...path, key]);
        }
        return event.kind === "bananas" ? bananasSwitch(event.count, at) : eventSwitch(event.kind, event.target, at);
      })
      .filter((ref): ref is SwitchRef => ref !== null);
    if (inputs.length === 0 || (rule.when === "all" && inputs.length < rule.events.length)) {
      played.set(key, null);
      return null;
    }
    let combined: SwitchRef;
    const first = inputs[0];
    if (inputs.length === 1 && first !== undefined) {
      combined = first;
    } else {
      combined = gate(rule.when, inputs, rule.wait === 0 ? script.remembered : inputs.some((input) => input.saved), `${ruleSeed}/gate`, at, name);
    }
    if (rule.wait > 0) {
      const wall = `${ruleSeed}/timer-wall`;
      objects.push({
        operation: "copyObject",
        fromMap: TIMER_WALL_MODEL.map,
        fromList: TIMER_WALL_MODEL.list,
        objectId: TIMER_WALL_MODEL.id,
        toList: TIMER_WALL_MODEL.list,
        idSeed: wall,
        moveTo: point([at[0], at[1] - TIMER_WALL_DEPTH, at[2]]),
        set: {
          comment: `MOD: ${name}, the timer's invisible wall`,
          "Scale.X": { $f32: 1 },
          "Scale.Y": { $f32: 1 },
          "Scale.Z": { $f32: 1 },
          [`Links.${combined.saved ? "SwitchSaveKill" : "SwitchKill"}`]: read(combined),
        },
      });
      preload.add(TIMER_WALL_MODEL.preload);
      const after = newSwitch(`${ruleSeed}/timer`, false, `${name} after ${rule.wait} s`);
      watch(`${ruleSeed}/watcher`, wall, Math.round(rule.wait * FRAMES_PER_SECOND), after, at, `${name}, wait ${rule.wait} s`, false);
      combined = after;
    }
    const result = script.remembered ? keep(combined, `${ruleSeed}/keep`, at, name) : combined;
    played.set(key, result);
    return result;
  };
  for (const { block, rules } of scripts) {
    const at = block.position;
    for (const rule of rules) {
      const ref = playedOf(block.id, rule.id, []);
      if (ref === null) {
        continue;
      }
      for (const action of rule.then) {
        const target = targetOf(action.target);
        if (target === null || !canDo(action.kind, target)) {
          continue;
        }
        const key = `${target.seed}|${action.kind}`;
        const entry = actions.get(key) ?? { kind: action.kind, target, at, refs: [] };
        if (!entry.refs.some((known) => known.seed === ref.seed)) {
          entry.refs.push(ref);
        }
        actions.set(key, entry);
      }
    }
  }
  for (const { kind, target } of actions.values()) {
    if (kind === "break") {
      breakable.add(target.seed);
    }
  }
  const combinedRef = (key: string, kind: ScriptActionKind, target: ScriptTarget, at: Vec3, refs: readonly SwitchRef[]): SwitchRef => {
    const first = refs[0];
    return refs.length === 1 && first !== undefined ? first : gate("any", refs, refs.some((one) => one.saved), `script-action/${key.replace("|", "/")}`, at, `${target.label} ${kind}`);
  };
  /** A giant zone on while the player is inside, that appears or leaves with `ref`; its own switch. */
  const keepOnZone = (seed: string, ref: SwitchRef, how: "appear" | "disappear", comment: string): SwitchRef => {
    const own = newSwitch(`${seed}/on`, false, `${comment} (player inside)`);
    objects.push({
      operation: "copyObject",
      fromMap: KEEP_ON_AREA_MODEL.map,
      fromList: KEEP_ON_AREA_MODEL.list,
      objectId: KEEP_ON_AREA_MODEL.id,
      toList: KEEP_ON_AREA_MODEL.list,
      idSeed: seed,
      remove: [...KEEP_ON_AREA_MODEL.remove],
      moveTo: point(world.center),
      set: {
        comment: `MOD: ${comment}`,
        "Scale.X": { $f32: world.size[0] / 10 },
        "Scale.Y": { $f32: world.size[1] / 10 },
        "Scale.Z": { $f32: world.size[2] / 10 },
        "Links.SwitchAreaOn": write(own),
        [`Links.${ACTION_LINKS[how](ref.saved)}`]: read(ref),
      },
    });
    return own;
  };
  // The camera zones of the scripts that play: as large as the player's world, each showing its Camera.
  for (const [seed, { label, shows }] of zones) {
    if (shows === undefined || !actions.has(`${seed}|appear`)) {
      continue;
    }
    objects.push({
      operation: "copyObject",
      fromMap: CAMERA_ZONE_MODEL.map,
      fromList: CAMERA_ZONE_MODEL.list,
      objectId: CAMERA_ZONE_MODEL.id,
      toList: CAMERA_ZONE_MODEL.list,
      idSeed: seed,
      moveTo: point(world.center),
      camera: { lookAt: point(shows.lookAt), angleH: dataNumber(shows.angleH), angleV: dataNumber(shows.angleV), distance: dataNumber(shows.distance) },
      // As the game's own fixed cameras of a scene (an NPC's "Look2"): not one of a prefab's.
      cameraSet: { "": { "Param.CameraStartInterpoleParam.InterpoleStep": { $i32: CAMERA_ZONE_ARRIVAL }, "Param.IsPrefabCamera": { $bool: false } } },
      set: {
        comment: `MOD: ${label}, its camera`,
        "Scale.X": { $f32: world.size[0] / 10 },
        "Scale.Y": { $f32: world.size[1] / 10 },
        "Scale.Z": { $f32: world.size[2] / 10 },
      },
    });
  }
  // The enemies a script makes appear, no script waiting for their end: a watcher brings them, one for those that come together.
  const together = new Map<string, { readonly enemies: ScriptTarget[]; readonly at: Vec3 }>();
  for (const { kind, target, at, refs } of actions.values()) {
    if (kind === "appear" && target.kind === "enemy" && !battles.has(target.seed)) {
      const by = refs.map((ref) => ref.seed).join("|");
      const known = together.get(by);
      if (known === undefined) {
        together.set(by, { enemies: [target], at });
      } else {
        known.enemies.push(target);
      }
    }
  }
  for (const { enemies, at } of together.values()) {
    const seed = `script-action/${enemies[0]?.seed ?? ""}/brings`;
    battle(seed, enemies, newSwitch(`${seed}/beaten`, false, `${enemies.map((enemy) => enemy.label).join(", ")} beaten`), at);
  }
  /** The watchers already told what wakes them (once each, however many enemies they bring). */
  const woken = new Set<string>();
  for (const [key, { kind, target, at, refs }] of actions) {
    if (kind === "nextLine") {
      nextLines.add(target.seed);
    }
    const watcher = kind === "appear" ? battles.get(target.seed) : undefined;
    if (watcher !== undefined) {
      if (!woken.has(watcher)) {
        woken.add(watcher);
        const ref = combinedRef(key, kind, target, at, refs);
        addLink(watcher, ACTION_LINKS.appear(ref.saved), read(ref));
      }
      continue;
    }
    const leaves = actions.get(`${target.seed}|disappear`);
    const comes = actions.get(`${target.seed}|appear`);
    if ((kind === "appear" || kind === "disappear") && leaves !== undefined && comes !== undefined && !breakable.has(target.seed) && !battles.has(target.seed)) {
      // Appears, then disappears: one sync link on (appeared AND not gone yet), made once, at the "appear" entry.
      if (kind === "appear") {
        const appeared = keepOnZone(`script-action/${target.seed}/appeared`, combinedRef(key, "appear", target, at, refs), "appear", `${target.label}, zone that appears with it`);
        const notGone = keepOnZone(
          `script-action/${target.seed}/not-gone`,
          combinedRef(`${target.seed}|disappear`, "disappear", target, leaves.at, leaves.refs),
          "disappear",
          `${target.label}, zone that leaves when it disappears`,
        );
        const present = gate("all", [appeared, notGone], false, `script-action/${target.seed}/present`, at, `${target.label} present`);
        addLink(target.seed, target.camera === true ? "SwitchAppear" : "SwitchSyncAppearKill", read(present));
      }
      continue;
    }
    let ref = combinedRef(key, kind, target, at, refs);
    if (kind === "appear" && !ref.saved && breakable.has(target.seed)) {
      ref = keep(ref, `script-action/${target.seed}/appear-keep`, at, `${target.label} appears`);
    }
    addLink(target.seed, ACTION_LINKS[kind](ref.saved), read(ref));
    // Broken for good: the piece keeps its state in a saved switch of its own (as the game's desert pieces).
    if (kind === "break" && ref.saved && links.get(target.seed)?.["Links.SwitchSaveBreakOn"] === undefined) {
      addLink(target.seed, "SwitchSaveBreakOn", write(newSwitch(`${target.seed}/broken-saved`, true, `${target.label} broken (kept)`)));
    }
  }
  return { switches, objects, links, breakable, nextLines, neverBack, preload: [...preload] };
}
