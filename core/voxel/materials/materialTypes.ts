/**
 * What is known of a material of the ground, such as "Rock131". The materials are read from the files of the game.
 *
 * This file has no other dependency, because the page of the editor reads it too.
 */

/** The materials of each type, in their order: { Rock: ["Rock131", "Rock189", "Rock190"] }. */
export type MaterialsByType = Readonly<Record<string, readonly string[]>>;

/**
 * The materials of several palettes. The key is how a map names its palette, such as "Default". "*" is the usual
 * palette of the game.
 */
export type VoxelMaterialPresets = Readonly<Record<string, MaterialsByType>>;

/** Red, green and blue, from 0 to 1. */
export type MaterialColour = readonly [red: number, green: number, blue: number];

export interface VoxelMaterialLook {
  readonly material: string;
  /** The picture of its colours, such as "Rock189_Alb". Null: it has none. */
  readonly texture: string | null;
  /** Its mean colour (sRGB). Null: the game gives none. */
  readonly average: MaterialColour | null;
  /** How many times more often its picture repeats, along X and Y. */
  readonly uvScale: readonly [number, number];
  /** The picture of its bumps, such as "Rock131_Pnrm". Its blue says how rough the material is. Null: it has none. */
  readonly packedTexture: string | null;
  readonly shine: VoxelMaterialShine;
  /** Whether the material is glass. */
  readonly glass: boolean;
  /**
   * The colour that its picture is multiplied by. Some materials have the same picture with another colour. Null: the
   * game gives none.
   */
  readonly tint: MaterialColour | null;
}

export interface VoxelMaterialShine {
  /** From 0 to 1, for the whole material. */
  readonly metalness: number;
  /** From 0 to 1, for the whole material. Null: the blue of its packed texture says it. */
  readonly roughness: number | null;
  /** The light on the edges of the material. Null: it has none of its own. */
  readonly rim: { readonly color: MaterialColour; readonly strength: number; readonly power: number } | null;
}

/** ⚠️ How many palettes one scene can have. The game stops while it loads a scene that has more. */
export const PALETTE_LIMIT = 12;

/** How a material behaves in the game. */
export interface VoxelMaterialSheet {
  readonly material: string;
  /** Its type, such as "Rock". Null: the game gives none. */
  readonly type: string | null;
  /** The material that shows once this one is dug. Null: the game gives none. */
  readonly innerMaterial: string | null;
  /** The settings of its type, such as "HardnessType": "Unbreakable". */
  readonly behaviour: Readonly<Record<string, string | number | boolean>>;
  /** Whether DK eats the pieces of the material when he breaks it. */
  readonly edible: boolean;
}
