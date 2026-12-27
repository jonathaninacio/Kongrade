/**
 * What an element of the mod is for the scripts, and what each event or action of a script can name.
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import type { ElementEventKind, ScriptActionKind } from "../../scripts/scriptTypes.ts";

/**
 * What an element is for the scripts:
 *   - "solid": a Write block;
 *   - "npc": a character that talks;
 *   - "giver": a character that gives a banana. Its lines are its own, so no script changes them;
 *   - "enemy": an enemy that a script can bring;
 *   - "placedEnemy": an enemy that must be there from the start, because no script can bring it;
 *   - "breakable": an object of the game that breaks;
 *   - "area": a Trigger area, which nobody sees;
 *   - "copy": any other object of the game.
 */
export type ScriptTargetKind = "banana" | "solid" | "npc" | "giver" | "enemy" | "placedEnemy" | "breakable" | "area" | "copy";

const SHOWN_KINDS: readonly ScriptTargetKind[] = ["banana", "solid", "npc", "giver", "enemy", "breakable", "copy"];

/**
 * The kinds of elements that each event or action can name. The menus, the tools of the AI and the export all use it.
 */
export const SCRIPT_WANTED: Readonly<Record<ElementEventKind | ScriptActionKind, readonly ScriptTargetKind[]>> = {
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

/** An element of the mod that a script names. */
export interface ScriptTarget {
  /** The `idSeed` of the operation that makes it. */
  readonly seed: string;
  readonly kind: ScriptTargetKind;
  readonly label: string;
  /** Its place in the map. When a script brings an enemy, the camera looks there. */
  readonly at?: Vector3 | undefined;
  /**
   * True for an area of the game that moves the camera. Such an area ignores one of the links that a script can use.
   */
  readonly camera?: boolean | undefined;
  /**
   * For a character that gives a banana of the mod: the `idSeed` of the banana. It is absent when the character gives
   * one of the game's bananas, because no script can know when that one is taken.
   */
  readonly gives?: string | undefined;
  /** True for an enemy that comes back some time after it is beaten. */
  readonly comesBack?: boolean | undefined;
}

/** Whether an element is one of the bananas that a script can count: a banana placed, or given by a character. */
export function countsAsBanana(target: ScriptTarget | null): boolean {
  return target?.kind === "banana" || target?.gives !== undefined;
}

/** Whether a script can do this action to this element. */
export function canDo(kind: ScriptActionKind, target: ScriptTarget | null): target is ScriptTarget {
  return target !== null && SCRIPT_WANTED[kind].includes(target.kind);
}

/** Whether a script can wait for this event of this element. */
export function canWaitFor(kind: ElementEventKind, target: ScriptTarget | null): target is ScriptTarget {
  return target !== null && (SCRIPT_WANTED[kind].includes(target.kind) || (kind === "taken" && target.gives !== undefined));
}
