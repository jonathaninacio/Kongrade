/**
 * The Script block: an element of the mod that holds a script. The Action mode shows it as a cube.
 *
 * The game never sees this block. The export turns the script into the switches and the logic objects of the game
 * (`export/`).
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { NewPlacement } from "../document/modDocument.ts";
import type { Script, ScriptRule } from "./scriptTypes.ts";

export const SCRIPT_KEY = "builtin:Script";
export const SCRIPT_NAME = "Script";
/** The longest name of a script. */
export const SCRIPT_NAME_MAX = 200;

export const DEFAULT_SCRIPT: Script = { form: "steps", remembered: true, color: "amber", start: null, steps: [{ wait: 0, then: [] }], rules: [] };

/** An element of the mod, as much as the scripts need it. */
export interface MaybeScript {
  readonly assetKey: string;
  readonly script?: Script | undefined;
}

export function isScriptBlock({ assetKey }: Pick<MaybeScript, "assetKey">): boolean {
  return assetKey === SCRIPT_KEY;
}

export function newScriptBlock(position: Vector3): NewPlacement {
  return { assetKey: SCRIPT_KEY, label: SCRIPT_NAME, position, rotation: [0, 0, 0], scale: [1, 1, 1], script: DEFAULT_SCRIPT };
}

/** The script of a Script block. A new block has none yet. */
export function scriptOf({ script }: Pick<MaybeScript, "script">): Script {
  return script ?? DEFAULT_SCRIPT;
}

/** All the scripts of a mod. */
export function scriptsAmong(placements: readonly MaybeScript[]): Script[] {
  return placements.filter(isScriptBlock).map(scriptOf);
}

/** The first id that none of these rules has: "r1", "r2"… */
export function newRuleId(rules: readonly Pick<ScriptRule, "id">[]): string {
  const taken = new Set(rules.map(({ id }) => id));
  let number = 1;
  while (taken.has(`r${number}`)) {
    number++;
  }
  return `r${number}`;
}
