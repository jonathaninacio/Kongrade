/**
 * The objects of the game that make a script work. The patch copies them, and gives them links of its own.
 */

import type { GameObject } from "../../../../core/bnzon/writtenCopies.ts";
import type { NamedObject } from "../../../../core/bnzon/writtenOperations.ts";
import { type WrittenFields, writtenInteger } from "../../../../core/bnzon/writtenValues.ts";

/** An object to copy, with the file that the map must load for it. */
export interface ScriptObject extends GameObject {
  readonly preload?: string;
}

/** An object that always needs a file. */
type LoadedObject = ScriptObject & { readonly preload: string };

/** Turns its output on once all its inputs are on. */
export const SWITCH_AND_MODEL: LoadedObject = {
  map: "BranchLevelStage",
  list: "ObjectList",
  id: "5fcb2c17-902c-4a95-b541-9ee4c417f17d",
  remove: ["Links.InputSwitchSaveG", "Links.InputSwitchSaveH"],
  preload: "Pack/Actor/SwitchAnd.pack",
};

/** Turns its output on once one of its inputs is on. */
export const SWITCH_OR_MODEL: ScriptObject = {
  map: "FortLevelStage",
  list: "ObjectList",
  id: "89ad71c0-23fd-400d-b879-83df49060354",
  remove: ["Links.InputSwitchSaveG", "Links.InputSwitchSaveH"],
  preload: "Pack/Actor/SwitchOr.pack",
};

/** Turns a switch on some time after the object that it watches is gone: an enemy beaten, or a wall taken away. */
export const WATCHER_MODEL: ScriptObject = {
  map: "DesertTutorialStage",
  list: "ObjectList",
  id: "00680f74-3347-4b2e-a0f5-0476ef56b2d0",
  remove: ["Links.WatchTargetEnemy", "Links.SwitchDeadOn"],
  preload: "Pack/Actor/AllDeadWatcher.pack",
};

/**
 * Brings its enemies when its switch turns on, with the camera on them, then turns a switch on once they are beaten.
 */
export const BATTLE_MODEL: ScriptObject = {
  map: "LakeTrialStage",
  list: "ObjectList",
  id: "fef4d597-a973-4e85-ba59-9a2b712f7f92",
  remove: ["Links.WatchTargetEnemyGroup1", "Links.SwitchAppear", "Links.SwitchDeadOn"],
  preload: "Pack/Actor/ContinuousBattleWatcher.pack",
};

/** An invisible wall. A wait is made of one: see `afterWait` in ruleSwitches.ts. */
export const TIMER_WALL_MODEL: ScriptObject = {
  map: "LakeLevelStage",
  list: "ObjectList",
  id: "70c1f804-a0b9-40fc-83bc-34c737f505c8",
  preload: "Pack/Actor/TransparentWall.pack",
};

/** Its switch is on while the player is inside this area. */
export const KEEP_ON_AREA_MODEL: ScriptObject = {
  map: "LakeLevelStage",
  list: "AreaList",
  id: "489d062f-fb81-42ce-b5a5-7221769ebafa",
  remove: ["Links.SwitchAreaOn"],
};

/** Shows a fixed camera while the player is inside this area. */
export const CAMERA_ZONE_MODEL: ScriptObject = { map: "LakeLevelStage", list: "AreaList", id: "8b4422c5-6541-4693-8f5f-c80a8e223adf" };

/** A piece of the game that breaks when a switch turns on. A Write block that a script breaks behaves as this one. */
export const BREAK_MODEL: NamedObject = { map: "IntervalDesertMeltStage", objectId: "a85f569d-b240-40f2-b23d-c2f3ab4b15c2" };

/** With these settings, only a switch breaks the piece, and its fragments keep the materials of the mod. */
export const BREAK_SETTINGS: WrittenFields = {
  TriggerType: writtenInteger(-1),
  FragmentNum: writtenInteger(4),
  FragmentSize: writtenInteger(1),
  MaterialType: "Invalid",
};
