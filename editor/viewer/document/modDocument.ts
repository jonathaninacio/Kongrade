/**
 * What a mod is made of, while the user makes it in Create.
 *
 * A mod is one of two kinds. A sublayer is a new floor, with a tunnel to come in and a tunnel to go out. A game layer
 * is a part of a map of the game that the user changes: it is only there in the risky mode.
 *
 * A document never changes. A change makes a new one, so the editor can go back to the one before.
 */

import type { Placement } from "../../../core/geometry/affine.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import type { BarrelShot } from "../blocks/barrel/barrelShot.ts";
import type { IntroCameras } from "../blocks/cameras/movingCameras.ts";
import type { CustomRain } from "../blocks/customRain.ts";
import type { Region } from "../blocks/region/regionBlock.ts";
import type { VoxelSolid } from "../blocks/voxelSolid.ts";
import type { Water } from "../blocks/waterBlock.ts";
import type { CatalogueAsset } from "../catalogue/capturedAsset.ts";
import type { WorldReset } from "../mood/worldMood.ts";
import type { Script } from "../scripts/scriptTypes.ts";
import type { NpcDialogue } from "../texts/dialogue/npcDialogue.ts";
import type { GameName } from "../texts/gameName.ts";
import type { ImportedModel } from "./importedModel.ts";
import type { ModInfo } from "./modInfo.ts";

export type ModDocument = SublayerDocument | GameLayerDocument;

export interface SublayerDocument extends ModParts {
  readonly kind: "sublayer";
  /** The tunnel where the player comes in. It is at the top. */
  readonly arrival: Tunnel;
  /** The tunnel that leads to the next floor. It is at the bottom. */
  readonly exit: Tunnel;
}

export interface GameLayerDocument extends ModParts {
  readonly kind: "gameLayer";
  /** The map of the game. */
  readonly stage: string;
  /** The scenario of the map that the user opened. The first one is 1. */
  readonly scenario: number;
  /** The other scenarios of the map that have the same mod. */
  readonly alsoIn?: readonly number[] | undefined;
  /** The place of the sublayer that View showed. Null: the whole map. */
  readonly sublayer: number | null;
}

/** What the two kinds of mods have. */
interface ModParts {
  /**
   * The identity of the mod: a UUID that it gets when it is made, and that never changes. Everything that the mod adds to
   * the game gets its Id from it. So two mods with the same name stay two mods, and the user can rename a mod: the player
   * keeps the bananas that he has.
   */
  readonly id: string;
  /** The name, the author and the other details. Undefined: the user did not write any yet. */
  readonly info?: ModInfo | undefined;
  readonly placements: readonly ModPlacement[];
  readonly switches: readonly ModSwitch[];
  /** The 3D models that the mod uses, or that only the mod has. */
  readonly models?: readonly ImportedModel[] | undefined;
  /** The cards of the catalogue that the mod uses, by their key (`modAssets.ts`). */
  readonly assets?: Readonly<Record<string, CatalogueAsset>> | undefined;
}

/** `position` is the middle of the ring of the tunnel. The ring is at the top of the tube. */
export type Tunnel = {
  readonly position: Vector3;
  readonly radius: number;
  /** Where the player looks when he lands, in degrees around the vertical. */
  readonly direction: number;
};

export type TunnelName = "arrival" | "exit";

/** A switch of the mod. Scripts and dialogues turn it on, and other elements wait for it. */
export interface ModSwitch {
  readonly id: string;
  /** The user gives it. */
  readonly name: string;
  /** True: the game keeps the switch in the save. False: the switch is off again when the player leaves the map. */
  readonly saved: boolean;
}

/** The longest name of a switch. */
export const SWITCH_NAME_MAX = 60;

/** The kinds of mods that "New" can make. */
export const MOD_KINDS = ["sublayer"] as const;
export type ModKind = (typeof MOD_KINDS)[number];

/** An element that is not in a mod yet. */
export type NewPlacement = Omit<ModPlacement, "id" | "pinned">;

/**
 * An element of the mod: a copy of something of the game, a copy of an imported model, or a block of Kongrade.
 *
 * `assetKey` says what it is: the key of a card, the key of a model (`importedModel.ts`) or the key of a block
 * (`blocks/blockKeys.ts`). The angles are in degrees. The optional fields are settings: a setting that is undefined has
 * its usual value.
 */
export interface ModPlacement extends Placement, CopySettings, PieceSettings, BlockSettings {
  readonly id: string;
  readonly assetKey: string;
  /** The name that the user sees. */
  readonly label: string;
  /** True: it is at the top of the list of elements. */
  readonly pinned: boolean;
  /** The name of its group. A group is only for the editor, unless it is baked. */
  readonly group?: string | undefined;
  /** For a Write block of a group: all the blocks of the group make one piece in the game (`bake/bakeTogether.ts`). */
  readonly baked?: true | undefined;
  /**
   * The switches of the mod that the element uses: from the name of a slot (editor/viewer/switches/switchSlots.ts) to
   * the id of a switch.
   */
  readonly switchLinks?: Readonly<Record<string, string>> | undefined;
}

/** The settings of the copy of an element of the game. */
interface CopySettings {
  /**
   * The Id of the only element that the copy places, when its card has several. Undefined: the copy places them all
   * (`placementAsset.ts`).
   */
  readonly element?: string | undefined;
  /** What a character says. */
  readonly dialogue?: NpcDialogue | undefined;
  /** What a character does while it waits. It is a place in a list of the game (`gameModels/npcAnimations.ts`). */
  readonly waitAnim?: number | undefined;
  /** The name of a banana, in every language. */
  readonly bananaName?: GameName | undefined;
  /** The name of a checkpoint, in every language. */
  readonly checkpointName?: GameName | undefined;
  /** The "Priority" of a voxel element in the game. */
  readonly priority?: number | undefined;
  /** How deep each rain digs, in metres, by the Id of its element. A rain that is not there does not dig. */
  readonly digDepths?: Readonly<Record<string, number>> | undefined;
}

/** The settings of a piece of ground: the copy of a piece of the game, a model or a Write block. */
interface PieceSettings {
  /** The size of the cells of the piece, in metres. */
  readonly cellSize?: number | undefined;
  /** The new material of each slot of the piece, by the old one. A slot that is not there keeps its material. */
  readonly materials?: Readonly<Record<string, string>> | undefined;
  /** The palette that gives its materials to the whole piece, such as "MeltLevel00". */
  readonly palette?: string | undefined;
  /** True: the rains of the mod do not change this piece. */
  readonly notAffectedByRain?: true | undefined;
}

/**
 * The settings of a block of Kongrade. Each one is for one kind of block, and the file of the block says what its
 * settings are.
 */
interface BlockSettings {
  readonly solid?: VoxelSolid | undefined;
  readonly customRain?: CustomRain | undefined;
  readonly water?: Water | undefined;
  readonly worldReset?: WorldReset | undefined;
  readonly script?: Script | undefined;
  readonly region?: Region | undefined;
  readonly barrel?: BarrelShot | undefined;
  /** The second box of a Recycle voxel. */
  readonly target?: Placement | undefined;
  /** The point that a Camera looks at. */
  readonly lookAt?: Vector3 | undefined;
  /** What the intro camera or the return camera shows. */
  readonly introCameras?: IntroCameras | undefined;
  /** True: the return camera shows the same thing as the intro camera. */
  readonly sameAsIntro?: true | undefined;
}
