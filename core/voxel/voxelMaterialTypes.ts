/**
 * The types of the game's terrain materials that the core reads (core/voxel/voxelMaterials.ts) and the editor shows.
 * Kept in the core, without dependencies: the patcher never depends on the editor.
 */

/**
 * The material presets of a scenario: by preset key ("Default", "Challenge"…, and "*" for the game's own default
 * preset), each material type's materials in order ({ Rock: ["Rock131", "Rock189", "Rock190"] }).
 */
export type VoxelMaterialPresets = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

/** How a material of the game looks. */
export interface VoxelMaterialLook {
  readonly material: string;
  /** Its colour texture ("Rock189_Alb"), or null when it has none. */
  readonly texture: string | null;
  /** Its average colour (sRGB, 0 to 1), or null when the game gives none. */
  readonly average: readonly [number, number, number] | null;
  /** How many times more often its texture repeats ("UvScale", X and Y); [1, 1] when the game gives none. */
  readonly uvScale: readonly [number, number];
  /** Its packed texture ("Rock131_Pnrm", BC7): normal in red and green, roughness in blue; null when it has none. */
  readonly packedTexture: string | null;
  readonly shine: VoxelMaterialShine;
  /**
   * Glass: the game draws it see-through, with the model material "GlassVoxelMaterial00" (a refraction shader; its
   * render settings say "opaque", so only its name tells). Crystal001 to Crystal004 (the race map's glass blocks).
   */
  readonly glass: boolean;
  /**
   * The colour its texture is multiplied by ("BaseColorMulColor", R, G, B, 0 to 1), or null when the game gives none: a
   * tinted material is another material on the same texture (Rock177, Arena's ochre rock, is Rock131's grey texture
   * tinted; proven in game on 2026-12-06).
   */
  readonly tint: readonly [number, number, number] | null;
}

/** How a material of the game shines (see core/voxel/voxelMaterials.ts). */
export interface VoxelMaterialShine {
  /** 0 to 1, for the whole material. */
  readonly metalness: number;
  /** 0 to 1 for the whole material, or null: the blue of its packed texture then. */
  readonly roughness: number | null;
  /** Its own rim light (colour 0 to 1, strength, power), or null. */
  readonly rim: { readonly color: readonly [number, number, number]; readonly strength: number; readonly power: number } | null;
}

/**
 * How many palettes (keys of a scene's "VoxelMaterialPresetList") the game can load in one scene: 12 loads, 13 crashes
 * at loading (proven in game on 2026-12-06). The game itself never declares more than 10.
 */
export const PALETTE_LIMIT = 12;

/**
 * What the game says of a material, for its sheet in the editor: its type ("Rock") and the type's settings (how it
 * breaks, whether DK can grab it…), and the material uncovered when it is dug ("InnerMaterial").
 */
export interface VoxelMaterialSheet {
  readonly material: string;
  /** Its type ("Rock", "Grass"…), or null when the game gives none. */
  readonly type: string | null;
  /** The material under it, uncovered when it is dug, or null. */
  readonly innerMaterial: string | null;
  /** The type's settings that say how it behaves ("HardnessType": "Unbreakable", "DulationCount": 3…), its parents' too. */
  readonly behaviour: Readonly<Record<string, string | number | boolean>>;
  /**
   * Whether DK eats its chunks when he breaks it (the material's own "IsEatable", its parents' too: 42 materials of the
   * game, Rock178 among them, seen in game by the user on 2026-12-10).
   */
  readonly edible: boolean;
}
