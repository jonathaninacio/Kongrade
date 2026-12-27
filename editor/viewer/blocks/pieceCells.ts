/**
 * The voxel pieces of a mod: the size of their cells and their materials.
 */

import type { ModPlacement } from "../document/modDocument.ts";

/**
 * The type of a piece in the game, by the size of its cells in metres. The game draws a piece on the cells of its type,
 * whatever the size of the cells of its file. So a piece of the mod has one of these sizes.
 *
 * "SculptureSceneMapObj" also has cells of 0.5 m, but its pieces are not on the map of the player.
 */
export const PIECE_TYPES: ReadonlyMap<number, string> = new Map([
  [0.5, "MapObj50cm"],
  [0.8, "MapObjDefault80cm"],
  [1, "MapObjDefault"],
  [1.2, "MapObjDefault120cm"],
  [1.5, "MapObjDefault150cm"],
]);

export const PIECE_CELL_SIZES: readonly number[] = [...PIECE_TYPES.keys()];

/**
 * Older sessions can have these sizes, that no type has. The piece gets the type that has the nearest smaller cells.
 */
export const OLD_PIECE_CELL_SIZES: ReadonlyMap<number, number> = new Map([
  [0.25, 0.5],
  [0.75, 0.8],
]);

/**
 * The cells of a copied piece, when the user did not choose. Smaller cells look nearly the same, but the file is five
 * times larger.
 */
export const DEFAULT_PIECE_CELL_SIZE = 1.2;

export function pieceTypeOf(cellSize: number): string {
  const type = PIECE_TYPES.get(cellSize);
  if (type === undefined) {
    throw new Error(`No piece type has cells of ${cellSize} m; the sizes are ${PIECE_CELL_SIZES.join(", ")} m.`);
  }
  return type;
}

export function cellSizeOf({ cellSize = DEFAULT_PIECE_CELL_SIZE }: Pick<ModPlacement, "cellSize">): number {
  return cellSize;
}

/** The name of a palette of the game, such as "MeltLevel00". */
export const PALETTE_NAME = /^[A-Za-z0-9_]{1,64}$/;
/** The name of a material of a piece, such as "Rock_Type_00". */
export const MATERIAL_SLOT = /^[A-Za-z]+_Type_\d{2}$/;
/** The lowest and the highest "Priority" of a copy. */
export const PRIORITY_RANGE = [-100000, 100000] as const;
/** The deepest that a rain can dig, in metres. */
export const DIG_DEPTH_MAX = 10;
