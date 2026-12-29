/**
 * Turns the Script blocks of a mod into what the game understands: switches, objects that turn them on or read them,
 * and links between them and the elements of the mod.
 *
 * It goes in three steps:
 *   1. each event that a script waits for turns a switch on (eventSwitches.ts);
 *   2. each rule turns a switch on once its events have happened and its wait is over (ruleSwitches.ts);
 *   3. each action is a link of an element that reads the switch of its rule (scriptActions.ts).
 *
 * The export of the mod then puts the result in the patch (editor/viewer/export/modPatch.ts).
 */

import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { addPlayedScene } from "./playedScenes.ts";
import { addCameraZone } from "./playerZones.ts";
import { actionKey, addActionLinks, addBattles, plannedActions } from "./scriptActions.ts";
import { type CompiledScripts, ScriptDraft } from "./scriptDraft.ts";
import { cameraZoneOf, newScriptRun, type ScriptedMod } from "./scriptRun.ts";

/** Writes the scripts of a mod. `relative` turns a place of the map into a place of the patch. */
export function compileScripts(mod: ScriptedMod, relative: (place: Vector3) => Vector3): CompiledScripts {
  const draft = new ScriptDraft(relative);
  const run = newScriptRun(mod, draft);
  const actions = plannedActions(run);
  for (const { kind, target } of actions.values()) {
    if (kind === "break") {
      draft.breakable.add(target.seed);
    }
  }
  for (const block of mod.blocks) {
    if (block.shows !== undefined && actions.has(actionKey(cameraZoneOf(block), "appear"))) {
      addCameraZone(run, block, block.shows);
    }
  }
  mod.scenes.forEach((scene) => addPlayedScene(run, scene));
  addBattles(run, actions);
  addActionLinks(run, actions);
  return draft;
}
