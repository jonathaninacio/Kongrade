/**
 * The Write, Erase and Dig blocks: shapes that make the ground of a mod, or take some of it away.
 *
 * The game has no such block. The export makes a piece of ground from each Write block. The Erase and Dig blocks that
 * touch it make holes in it. They only dig the Write blocks: they never change the pieces of the game.
 */

import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { SOLID_EFFECTS, type SolidEffect, type SolidForm, type SolidRelief } from "../../../core/voxel/solids/solidTypes.ts";
import type { ModDocument, ModPlacement, NewPlacement } from "../document/modDocument.ts";
import { withPlacementChanged } from "../document/placementList.ts";
import { VOXEL_SOLID_KEY } from "./blockKeys.ts";

/** The side of a block that is not stretched, in metres. */
export const VOXEL_SOLID_UNIT = AREA_METRES;

export type VoxelSolid = {
  readonly form: SolidForm;
  readonly effect: SolidEffect;
  /**
   * The material that a Write block has, or that a Dig block leaves, such as "Rock_Type_00". An Erase block does not
   * use it.
   */
  readonly material: string;
  /** The id of the imported model that gives its shape to the block, when the form is "model". */
  readonly model?: string | undefined;
  /** The material of each part of the model, for this block only. Null: the part keeps the material of the model. */
  readonly partMaterials?: readonly (string | null)[] | undefined;
  /** How many sides a cylinder has. Undefined: it is round. */
  readonly sides?: number | undefined;
  /** How round the edges are, in metres. */
  readonly rounding?: number | undefined;
  /** The bumps of the surface. */
  readonly relief?: SolidRelief | undefined;
  /** True: the bumps are turned off. The block keeps their settings. */
  readonly reliefOff?: true | undefined;
};

/** What the user can choose for the bumps, in metres. */
export const RELIEF_STRENGTHS = [0, 1, 2, 4, 8] as const;
export const RELIEF_SIZES = [4, 5, 6, 8, 10, 13, 16, 20, 25, 32] as const;
/** The slider of the round edges, in metres. */
export const SOLID_ROUNDING_MAX = 10;
export const SOLID_ROUNDING_STEP = 0.25;

/** The longest name of a block. */
export const VOXEL_SOLID_NAME_MAX = 60;

const DEFAULT_VOXEL_SOLID: VoxelSolid = { form: "cube", effect: "write", material: "Rock_Type_00" };
/** The size of a new block, in tens of metres. */
const NEW_SCALE: Vector3 = [0.6, 0.6, 0.6];

/** The catalogue has one card for each effect. The key of a card is this, then the effect. */
const CARD_KEY_START = `${VOXEL_SOLID_KEY}/`;

export function voxelSolidCardKey(effect: SolidEffect): string {
  return `${CARD_KEY_START}${effect}`;
}

/** The block that a card places. Null when it is the card of something else. */
export function voxelSolidOfCard(key: string): Pick<VoxelSolid, "form" | "effect"> | null {
  const effect = SOLID_EFFECTS.find((candidate) => voxelSolidCardKey(candidate) === key);
  return effect === undefined ? null : { form: "cube", effect };
}

export function isVoxelSolid({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey === VOXEL_SOLID_KEY;
}

export function voxelSolidOf({ solid = DEFAULT_VOXEL_SOLID }: Pick<ModPlacement, "solid">): VoxelSolid {
  return solid;
}

/** True for a block that makes ground. */
export function isWriteBlock(placement: Pick<ModPlacement, "assetKey" | "solid">): boolean {
  return isVoxelSolid(placement) && voxelSolidOf(placement).effect === "write";
}

/** The name of a block that the user did not name: "Cube Write". */
export function voxelSolidName({ form, effect }: Pick<VoxelSolid, "form" | "effect">): string {
  return [form, effect].map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

export function newVoxelSolid(position: Vector3, chosen: Pick<VoxelSolid, "form" | "effect">): NewPlacement {
  const solid: VoxelSolid = { ...DEFAULT_VOXEL_SOLID, ...chosen };
  return { assetKey: VOXEL_SOLID_KEY, label: voxelSolidName(solid), position, rotation: [0, 0, 0], scale: NEW_SCALE, solid };
}

/**
 * The mod with another shape, effect or material for a block. A block that the user did not name gets a new name too.
 */
export function withVoxelSolid(document: ModDocument, id: string, solid: VoxelSolid, palette?: string): ModDocument {
  return withSolidChanged(document, id, (placement) => {
    const hasItsOwnName = placement.label !== voxelSolidName(voxelSolidOf(placement));
    return { ...placement, solid, label: hasItsOwnName ? placement.label : voxelSolidName(solid), palette: palette ?? placement.palette };
  });
}

/** An empty name gives the block its first name again. */
export function withVoxelSolidLabel(document: ModDocument, id: string, typed: string): ModDocument {
  const name = typed.trim().slice(0, VOXEL_SOLID_NAME_MAX);
  return withSolidChanged(document, id, (placement) => ({ ...placement, label: name || voxelSolidName(voxelSolidOf(placement)) }));
}

function withSolidChanged(document: ModDocument, id: string, change: (placement: ModPlacement) => ModPlacement): ModDocument {
  return withPlacementChanged(document, id, (placement) => (isVoxelSolid(placement) ? change(placement) : placement));
}
