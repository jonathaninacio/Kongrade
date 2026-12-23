/**
 * The types of the decor the game puts on its terrain materials (core/voxel/materialDecor.ts reads it), shared with the
 * editor. Kept in the core, without dependencies: the patcher never depends on the editor.
 */

/** A placement of decor of the game: the decor models it puts on its materials. */
export interface MaterialDecorPlacement {
  /** Its name in the game ("Grass050Placement03"). */
  readonly name: string;
  /** Its material, and the others it is for too. */
  readonly material: string;
  readonly others: readonly string[];
  /** The models placed ahead of time, on the pieces of the game's own levels. */
  readonly fixed: readonly string[];
  /** The models placed while playing, where the material appears, or null when it gives none. */
  readonly growing: {
    readonly models: readonly { readonly name: string; readonly share: number | null }[];
    /** "DynamicPlacementProbability" and "PlacedModelsMaxNum", as the game gives them (null: not given). */
    readonly chance: number | null;
    readonly most: number | null;
  } | null;
}

/** The decor the game puts on a material: the placements that name it. */
export interface MaterialDecor {
  readonly material: string;
  readonly placements: readonly MaterialDecorPlacement[];
}
