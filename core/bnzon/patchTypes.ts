/**
 * A .bnzon patch after it has been read and checked: what the mod is, where it goes, and its operations.
 */

import type { Vector3 } from "../geometry/vector3.ts";
import type { BnzonOperation, FieldChange } from "./bnzonTypes.ts";
import type { PatchEnvEffect, PatchEnvironment } from "./moodTypes.ts";

/** The only version of the format that this code reads and writes. */
export const BNZON_FORMAT_VERSION = 1;
export const BNZON_FORMAT_NAME = "bnzon";

/**
 * The `map` of a sublayer patch. A sublayer is a new floor: Kongrade Patcher chooses its map when it places it.
 *
 * The name of a map of the game never starts with "$", so this one cannot be mistaken for a real map.
 */
export const SUBLAYER_MAP = "$sublayer";

/**
 * A tunnel that Kongrade Patcher makes: the top of its ring, the way it faces in degrees around the vertical, its
 * radius.
 */
export interface PatchTunnel {
  readonly position: Vector3;
  readonly direction: number;
  readonly radius: number;
}

/**
 * The tunnels of a mod. A sublayer has both, and its arrival is at 0, 0, 0: its places are measured from there. A
 * change to a map of the game can have an exit, in the places of that map.
 */
export interface PatchTunnels {
  readonly arrival: PatchTunnel | null;
  readonly exit: PatchTunnel | null;
}

/** A box of a sublayer that Kongrade Patcher makes an area of: its middle, and its size in tens of metres. */
export interface PatchFloorBox {
  readonly position: Vector3;
  readonly scale: Vector3;
}

export interface PatchFloorBoxes {
  readonly mapBorder: PatchFloorBox;
  readonly floorArea: PatchFloorBox;
  /** Where DK lands. Its middle starts the intro of the floor. */
  readonly landing: PatchFloorBox;
  /** The box that DK cannot leave. Absent in the mods made before it. */
  readonly worldWall?: PatchFloorBox | undefined;
  /** The box that catches a fall. Absent in the mods made before it. */
  readonly deathZone?: PatchFloorBox | undefined;
}

/** The rail of an intro's camera. The camera goes from one key to the next, and it always looks at the target. */
export interface IntroRail {
  readonly keys: readonly { readonly camera: Vector3; readonly target: Vector3 }[];
  /** In frames. */
  readonly duration: number;
}

/** What only a sublayer can say of its floor. Its places are measured from its arrival tunnel. */
export interface SublayerSettings {
  /** The point that the camera of the intro turns around. Absent: 34 m above the landing, as in the game. */
  readonly introCamera?: Vector3 | undefined;
  /** The rail of that camera. Absent: it turns around its point. */
  readonly introRail?: IntroRail | undefined;
  /** Changes to the settings of the intro's cameras, by the link that holds each camera. */
  readonly introCameraSet?: ReadonlyMap<string, readonly FieldChange[]> | undefined;
  /** Changes to the fields of the intro. They come after those of Kongrade Patcher. */
  readonly introSet?: readonly FieldChange[] | undefined;
  /** Files that the intro needs, besides its own. */
  readonly introPreload?: readonly string[] | undefined;
  /** The same as `introCamera`, for a save that starts again at the checkpoint of the floor. Absent: the intro's. */
  readonly returnCamera?: Vector3 | undefined;
  readonly returnRail?: IntroRail | undefined;
  /** The mood of the floor, borrowed from a level of the game. Absent: the mood of the level. */
  readonly environment?: PatchEnvironment | undefined;
  /** The ambient effect of the floor: one of the game, or "none". Absent: the one of the level. */
  readonly envEffect?: PatchEnvEffect | undefined;
}

/** What the author says of the mod. A text that the patch does not give is null. */
export interface PatchDetails {
  /** The version of the mod, as its author writes it: "1.2", "beta 3"… */
  readonly version: string | null;
  readonly description: string | null;
  /** How to reach the author: an address, a name on a forum… */
  readonly contact: string | null;
  readonly website: string | null;
  /** What changed in this version. Kongrade Patcher shows it when it updates the mod. */
  readonly releaseNotes: string | null;
  /** How many layers of the game the mod makes. */
  readonly layerCount: number;
  /** The names of the layers, the top one first. There can be fewer names than layers. */
  readonly sublayerNames: readonly string[];
}

/** Where a mod goes in the game. */
export interface PatchPlace extends SublayerSettings {
  /** "map": the mod changes a map of the game. "sublayer": it is a new floor. */
  readonly kind: "map" | "sublayer";
  /**
   * The one map that the mod changes. It can read other maps, to copy their objects, but it cannot change them. The
   * editor opens this map.
   */
  readonly map: string;
  /** The scenario that the editor opens. It is the first one of the patch's list. */
  readonly scenario: number;
  /**
   * The scenarios where the mod can be played. Kongrade Patcher makes the tunnels in each of them, and it puts the
   * sublayers under each of them.
   *
   * The file gives them in "scenario", in one of two forms:
   *   - a list, such as [3, 1, 2]: the mod is in these three, and the editor opens scenario 3. An operation that names
   *     no scenario changes these three.
   *   - a number, such as 3: the mod is in scenario 3 only. An operation that names no scenario changes every scenario
   *     of the map.
   */
  readonly scenarios: readonly number[];
  readonly tunnels: PatchTunnels;
  /** The boxes of a sublayer. Null: the patch gives none. */
  readonly floorBoxes: PatchFloorBoxes | null;
}

export interface BnzonPatch extends PatchPlace, PatchDetails {
  readonly formatVersion: number;
  /**
   * The version of the recomp that the mod was made with, such as "0.5.1+44ba6b1". Another one may read the files
   * differently.
   */
  readonly recompVersion: string;
  readonly game: string;
  readonly gameVersion: string;
  /** The program that wrote the patch. */
  readonly tool: string;
  readonly name: string;
  readonly author: string;
  /** The text that the Ids of the new objects are computed from. Two mods with different texts never share an Id. */
  readonly idNamespace: string;
  /** True when the mod changes what the game already has, not only adds to it. */
  readonly risky: boolean;
  readonly operations: readonly BnzonOperation[];
}
