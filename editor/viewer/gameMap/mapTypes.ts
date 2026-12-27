/**
 * A map of the game, as the window receives it. These are plain data, so they can go from the main program to the
 * window.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import type { Placement } from "../../../core/geometry/affine.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { MaterialChangeRule } from "../../../core/voxel/materials/materialChange.ts";
import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import type { ElementShape } from "../gameModels/modelTypes.ts";
import type { RailGraph } from "./rails.ts";

/**
 * What a link leads to: an object of the map, a switch, or something else. A switch is only in links, never in the
 * lists of the map.
 */
export const LINK_TARGET_KINDS = ["object", "switch", "other"] as const;
export type LinkTargetKind = (typeof LINK_TARGET_KINDS)[number];

/**
 * A link from an object to its target. The game writes a whole copy of the target in the link, with its place and its
 * own links. Some targets are only there, such as the points of a "KeyMoveNext".
 */
export interface SceneLink {
  /** Such as "SwitchSaveAppear" or "KeyMoveNext". */
  readonly name: string;
  readonly targetId: string;
  /** "Read", "Write" or "Normal". */
  readonly linkType: string;
  readonly targetKind: LinkTargetKind;
  /** A name to show: the comment of the target, or its kind. */
  readonly targetLabel: string;
  /** The actor of the target. */
  readonly targetUnit: string;
  readonly targetClass: string;
  /** The links of the copy of the target. */
  readonly targetLinks: readonly SceneLink[];
}

/** An object of a map. Its turn is in degrees. */
export interface SceneObject extends Placement, ElementShape {
  readonly id: string;
  /** The list of the map that has it, such as "ObjectList", "AreaList" or "VoxelObjList". */
  readonly list: string;
  readonly className: string;
  /** Its actor. */
  readonly unitName: string;
  /** A name to show: its comment, or its kind. */
  readonly label: string;
  /**
   * True: the game does not read it, because the ground of this map is already made. The object was only used to make
   * this ground (`ignoredObjects.ts`). The "source" mode shows it.
   */
  readonly ignoredByGame: boolean;
  readonly addedByPatch: boolean;
  /** True: the object is in the game, and the open mod changes it. */
  readonly changedByPatch: boolean;
  /** True: this piece digs the pieces that it goes through. The game does not show it. */
  readonly isEraser: boolean;
  /** The Ids of the erasers that dig this piece. */
  readonly carvedBy: readonly string[];
  /** The materials that it changes into others. Null: it is not a piece that changes materials. */
  readonly materialChange: MaterialChangeRule | null;
  readonly links: readonly SceneLink[];
  /** All its other fields, as a patch writes them (`core/bnzon/taggedValue.ts`). */
  readonly fields: JsonObject;
  /** The rails and the stations of a minecart. */
  readonly rail?: RailGraph | null;
  /** The second box of a RecycleVoxel. The object itself is the first one. */
  readonly recycleTarget?: Placement | null;
  /** Where a barrel shoots DK. */
  readonly shot?: GameShot | null;
}

/** The shot of a barrel of the game, from the barrel to the place where DK lands. */
export interface GameShot {
  readonly from: Vector3;
  readonly landing: Vector3;
  /** How high DK goes, in metres. */
  readonly arcHeight: number;
  /** True: DK goes straight to the target. */
  readonly straight: boolean;
}

/** A switch, with the Ids of the objects that turn it on (`writers`) and of the ones that use it (`readers`). */
export interface SceneSwitch {
  readonly id: string;
  readonly label: string;
  /** True: the save of the player keeps it. */
  readonly saved: boolean;
  readonly writers: readonly string[];
  readonly readers: readonly string[];
}

/** One scenario of a map. */
export interface SceneData {
  readonly stage: string;
  /** From 1. */
  readonly scenario: number;
  readonly scenarioCount: number;
  readonly objects: readonly SceneObject[];
  readonly switches: readonly SceneSwitch[];
  /** The name of the mod that is applied to the map. Null: there is none. */
  readonly patchName: string | null;
  /** What the mod did, one line for each operation. */
  readonly patchReport: readonly string[];
  readonly warnings: readonly string[];
  /** The palettes of the map (`core/voxel/materials/palettes.ts`). */
  readonly materialPresets: VoxelMaterialPresets;
}

/** A hole that opens when DK breaks its peg. */
export interface SinkholeShape {
  readonly pegId: string;
  readonly pegPosition: Vector3;
  /** The top of the hole. */
  readonly position: Vector3;
  /** Its radius is 5 m for each unit of X or Z, the larger one. Its depth is 5 m for each unit of Y. */
  readonly scale: Vector3;
}
