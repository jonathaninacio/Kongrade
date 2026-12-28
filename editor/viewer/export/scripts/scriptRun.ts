/**
 * What the export knows of the scripts of a mod while it writes them.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { SceneForGame } from "../../scripts/sceneOfScript.ts";
import { scriptOf } from "../../scripts/scriptBlock.ts";
import { scriptRules, startRuleOf } from "../../scripts/scriptRules.ts";
import type { ElementEventKind, Script, ScriptActionKind, ScriptRule } from "../../scripts/scriptTypes.ts";
import type { ScriptDraft, SwitchRef } from "./scriptDraft.ts";
import { canDo, type ScriptTarget } from "./scriptTarget.ts";

/** A Script block to write. */
export interface ScriptBlockInput {
  readonly id: string;
  readonly label: string;
  readonly position: Vector3;
  readonly script?: Script | undefined;
  /** What the camera shows while the script plays. Absent when it shows nothing, or when a conversation shows it. */
  readonly shows?: SceneForGame;
}

/** A box, in metres, that the player never leaves. An area as large as this box always has the player inside. */
export interface ScriptWorld {
  readonly center: Vector3;
  readonly size: Vector3;
}

/** The scene of a character, that a script of its conversation plays with. */
export interface PlayedScene {
  /** The id of the character. */
  readonly character: string;
  /** Whether it stays played for good. If not, it plays again at the next visit. */
  readonly remembered: boolean;
}

/** The mod as the scripts see it. */
export interface ScriptedMod {
  readonly blocks: readonly ScriptBlockInput[];
  /** What the element with this id is. Null when it is gone, or when no script can use it: it is then left out. */
  readonly targetOf: (id: string) => ScriptTarget | null;
  /** The ids of the bananas of the mod, for the scripts that count them. */
  readonly bananas: readonly string[];
  /** The scenes that must not play again. */
  readonly scenes: readonly PlayedScene[];
  readonly world: ScriptWorld;
}

/** A script with its rules. */
export interface RunScript {
  readonly block: ScriptBlockInput;
  readonly script: Script;
  readonly rules: readonly ScriptRule[];
}

export interface ScriptRun extends Pick<ScriptedMod, "targetOf" | "bananas" | "world"> {
  readonly draft: ScriptDraft;
  readonly scripts: readonly RunScript[];
  /** The events whose switch the save must keep, by `eventKey`. */
  readonly savedEvents: ReadonlySet<string>;
  /** The ids of the elements that a script makes appear. They are not there at the start. */
  readonly appearing: ReadonlySet<string>;
  /** The ids of the elements that a script makes disappear. */
  readonly leaving: ReadonlySet<string>;
  /** The watcher that brings each enemy, by the seed of the enemy. */
  readonly battles: Map<string, string>;
  /** The switch of each number of bananas that a script waits for. */
  readonly bananaCounts: Map<number, SwitchRef>;
  /** The switch that says that a rule has played, by script and rule. Null when the rule can never play. */
  readonly playedRules: Map<string, SwitchRef | null>;
}

export const eventKey = (kind: ElementEventKind, id: string): string => `${kind}:${id}`;

/** The id and the seed of the area that shows the camera of a script. */
export const cameraZoneOf = (block: Pick<ScriptBlockInput, "id">): string => `script/${block.id}/camera-zone`;

export function newScriptRun(mod: ScriptedMod, draft: ScriptDraft): ScriptRun {
  const scripts = mod.blocks.map((block): RunScript => {
    const script = scriptOf(block);
    return { block, script, rules: [...scriptRules(script), ...cameraRules(block, script)] };
  });
  const cameras = new Map(mod.blocks.filter((block) => block.shows !== undefined).map((block) => [cameraZoneOf(block), block]));
  const targetOf = (id: string): ScriptTarget | null => {
    const block = cameras.get(id);
    return block === undefined ? mod.targetOf(id) : { seed: id, kind: "copy", label: `${block.label} camera`, camera: true };
  };
  return {
    draft,
    scripts,
    targetOf,
    bananas: mod.bananas,
    world: mod.world,
    savedEvents: savedEventsOf(scripts, mod.bananas),
    appearing: targetsOf(scripts, "appear", targetOf),
    leaving: targetsOf(scripts, "disappear", targetOf),
    battles: new Map(),
    bananaCounts: new Map(),
    playedRules: new Map(),
  };
}

/** The two rules that show the camera of a script: it comes when the script starts, and leaves after its time. */
function cameraRules(block: ScriptBlockInput, script: Script): ScriptRule[] {
  const start = startRuleOf(script);
  if (block.shows === undefined || start === undefined) {
    return [];
  }
  const target = cameraZoneOf(block);
  return [
    { id: "camera", when: start.when, events: start.events, wait: 0, then: [{ kind: "appear", target }] },
    { id: "camera-end", when: "all", events: [{ kind: "rule", target: "camera" }], wait: block.shows.seconds, then: [{ kind: "disappear", target }] },
  ];
}

/**
 * The events that the save must keep. A script that plays once for good needs them, and so does a script that counts
 * bananas: the player can take them in several visits.
 */
function savedEventsOf(scripts: readonly RunScript[], bananas: readonly string[]): ReadonlySet<string> {
  const saved = new Set<string>();
  for (const { script, rules } of scripts) {
    for (const event of rules.flatMap((rule) => rule.events)) {
      if ((event.kind === "taken" || event.kind === "broken") && script.remembered) {
        saved.add(eventKey(event.kind, event.target));
      } else if (event.kind === "bananas") {
        bananas.forEach((id) => saved.add(eventKey("taken", id)));
      }
    }
  }
  return saved;
}

/** The elements that the scripts do this action to. */
function targetsOf(scripts: readonly RunScript[], kind: ScriptActionKind, targetOf: ScriptRun["targetOf"]): ReadonlySet<string> {
  const actions = scripts.flatMap(({ rules }) => rules.flatMap((rule) => rule.then));
  return new Set(actions.filter((action) => action.kind === kind && canDo(kind, targetOf(action.target))).map((action) => action.target));
}
