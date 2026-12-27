/**
 * The types of voxel pieces of the game.
 */

/**
 * The size of the cells of each type, in metres.
 *
 * The game makes a piece again on the grid of its type. So the grid of the piece must have cells of the same size.
 * "SculptureSceneMapObj" is the only one that the map of the game's menu does not show.
 */
export const CELL_SIZE_BY_PARTS_TYPE: Readonly<Record<string, number>> = {
  SculptureSceneMapObj: 0.5,
  MapObj50cm: 0.5,
  MapObjDefault80cm: 0.8,
  MapObjDefault: 1.0,
  MapObjDefault120cm: 1.2,
  MapObjDefault150cm: 1.5,
};

/** The size of the cells of a type that a patch names. It refuses the types that are not known. */
export function cellSizeOf(partsType: string): number {
  const cellSize = Object.hasOwn(CELL_SIZE_BY_PARTS_TYPE, partsType) ? CELL_SIZE_BY_PARTS_TYPE[partsType] : undefined;
  if (cellSize === undefined) {
    throw new Error(`the piece type "${partsType}" is unknown. Known types: ${Object.keys(CELL_SIZE_BY_PARTS_TYPE).join(", ")}.`);
  }
  return cellSize;
}
