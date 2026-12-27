/**
 * A whole patch, as Kongrade writes it: what the mod is, what its floor is made of, and its operations.
 *
 * Kongrade Patcher reads the same text and checks it (core/bnzon/parseBnzon.ts). A field that is `undefined` is left
 * out of the text.
 *
 * The editor's window uses this file, so it imports nothing that needs Node.
 */

import type { MoodSettingsByFile } from "../game/moodSettings.ts";
import type { WrittenOperation } from "./writtenOperations.ts";
import type { WrittenPoint } from "./writtenValues.ts";

/** A tunnel of the mod: the top of its ring, the way it faces in degrees, and its radius. */
export interface WrittenTunnel {
  readonly position: WrittenPoint;
  readonly direction: number;
  readonly radius: number;
}

/** A box of a sublayer: its middle, and its size in tens of metres. */
export interface WrittenFloorBox {
  readonly position: WrittenPoint;
  readonly scale: WrittenPoint;
}

/** A camera that moves from one view to another. `duration` is in frames. */
export interface WrittenMovingCamera {
  readonly position: WrittenPoint;
  readonly rail: {
    readonly keys: readonly { readonly camera: WrittenPoint; readonly target: WrittenPoint }[];
    readonly duration: number;
  };
}

/** The mood of a sublayer: a profile of one of the game's levels, with the settings that the author changed. */
export interface WrittenMood {
  readonly from: string;
  readonly profile: string;
  readonly settings?: MoodSettingsByFile | undefined;
  readonly levelGrading?: true | undefined;
  readonly noGlow?: true | undefined;
}

/** What only a sublayer has. */
export interface WrittenSublayer {
  readonly kind?: "sublayer";
  readonly mapBorder?: WrittenFloorBox;
  readonly floorArea?: WrittenFloorBox;
  readonly landing?: WrittenFloorBox;
  readonly worldWall?: WrittenFloorBox;
  readonly deathZone?: WrittenFloorBox;
  readonly introCamera?: WrittenMovingCamera | undefined;
  readonly returnCamera?: WrittenMovingCamera | undefined;
  readonly environment?: WrittenMood | undefined;
  readonly envEffect?: string | undefined;
}

export interface WrittenPatch extends WrittenSublayer {
  readonly format: "bnzon";
  readonly formatVersion: 1;
  readonly recompVersion: string | undefined;
  readonly game: string;
  readonly gameVersion: string | undefined;
  readonly tool: string;
  readonly name: string;
  readonly author: string;
  readonly version?: string | undefined;
  readonly description?: string | undefined;
  readonly contact?: string | undefined;
  readonly website?: string | undefined;
  readonly releaseNotes?: string | undefined;
  readonly idNamespace: string;
  /** The map and the scenarios that the mod changes. A sublayer has neither. */
  readonly map?: string;
  readonly scenario?: number | readonly number[];
  readonly arrival?: WrittenTunnel | undefined;
  readonly exit?: WrittenTunnel | undefined;
  readonly layerCount?: number;
  readonly sublayerNames?: readonly string[] | undefined;
  /** True when the mod changes one of the game's own maps. */
  readonly risky?: true | undefined;
  readonly operations: readonly WrittenOperation[];
}

/** The text of a patch, indented so that a person can read it. */
export function patchText(patch: WrittenPatch, clean: (text: string) => string = (text) => text): string {
  return `${JSON.stringify(patch, (_key, value: unknown) => (typeof value === "string" ? clean(value) : value), 2)}\n`;
}
