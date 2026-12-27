/**
 * The decor that the game puts on the ground: tall grass, flowers, small stones. The ground of each material has its
 * own.
 *
 * This file has no other dependency, because the page of the editor reads it too.
 */

/** A setting that puts models of decor on some materials. */
export interface MaterialDecorPlacement {
  /** Its name in the game, such as "Grass050Placement03". */
  readonly name: string;
  readonly material: string;
  /** The other materials that get the same decor. */
  readonly others: readonly string[];
  /** The models that are already placed when a level of the game loads. */
  readonly fixed: readonly string[];
  /** The models that appear while the player plays. Null: the setting has none. */
  readonly growing: GrowingDecor | null;
}

/** The numbers are the ones of the game. Null: the game does not give the number. */
export interface GrowingDecor {
  readonly models: readonly { readonly name: string; readonly share: number | null }[];
  readonly chance: number | null;
  readonly most: number | null;
}

/** All the settings that put decor on a material. */
export interface MaterialDecor {
  readonly material: string;
  readonly placements: readonly MaterialDecorPlacement[];
}

/** How many plants or stones of each model there are. The largest number is first. */
export type DecorCount = readonly { readonly model: string; readonly count: number }[];
