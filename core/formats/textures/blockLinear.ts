/**
 * Puts the blocks of a texture in rows. The console keeps them in another order, called "block linear", which its
 * graphics chip reads faster.
 *
 * The picture is cut into groups of 64 bytes × 8 rows. The groups are in columns, and a column is up to 32 groups high.
 * Inside a group, the bytes are in packs of 16, which are also mixed.
 *
 * Here, a picture is counted in blocks. For a texture that is not compressed, a block is one pixel.
 */

const GROUP_WIDTH = 64;
const GROUP_ROWS = 8;
const GROUP_SIZE = GROUP_WIDTH * GROUP_ROWS;
const PACK_WIDTH = 16;

/** The size of a picture, in blocks. */
export interface BlockGrid {
  readonly wide: number;
  readonly tall: number;
  readonly bytesPerBlock: number;
}

/** The number of groups that are side by side in a picture. */
function groupsAcross({ wide, bytesPerBlock }: BlockGrid): number {
  return Math.ceil((wide * bytesPerBlock) / GROUP_WIDTH);
}

/** Where a block of the picture is in the bytes of the console. A column has `columnHeight` groups. */
export function blockLinearPlace(grid: BlockGrid, x: number, y: number, columnHeight: number): number {
  const byteX = x * grid.bytesPerBlock;
  const columnRows = GROUP_ROWS * columnHeight;
  const columnsBefore = Math.floor(y / columnRows) * groupsAcross(grid) + Math.floor(byteX / GROUP_WIDTH);
  const groupsBefore = columnsBefore * columnHeight + Math.floor((y % columnRows) / GROUP_ROWS);
  return groupsBefore * GROUP_SIZE + packNumber(Math.floor((byteX % GROUP_WIDTH) / PACK_WIDTH), y % GROUP_ROWS) * PACK_WIDTH + (byteX % PACK_WIDTH);
}

/** The number of a pack in its group. The console mixes the bits of its column (0 to 3) and of its row (0 to 7). */
function packNumber(column: number, row: number): number {
  return (row & 0b011) | ((column & 0b01) << 2) | ((row & 0b100) << 1) | ((column & 0b10) << 3);
}

/**
 * The height of the columns of a level that has `tall` blocks. A small level has smaller columns than the first level.
 */
export function levelColumnHeight(tall: number, firstLevelHeight: number): number {
  let height = firstLevelHeight;
  while (height > 1 && tall <= (height / 2) * GROUP_ROWS) {
    height /= 2;
  }
  return height;
}

/** Gives the blocks of a picture row by row. */
export function rowsFromBlockLinear(stored: Uint8Array, grid: BlockGrid, columnHeight: number): Uint8Array {
  const { wide, tall, bytesPerBlock } = grid;
  const rows = new Uint8Array(wide * tall * bytesPerBlock);
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const from = blockLinearPlace(grid, x, y, columnHeight);
      if (from + bytesPerBlock <= stored.length) {
        rows.set(stored.subarray(from, from + bytesPerBlock), (y * wide + x) * bytesPerBlock);
      }
    }
  }
  return rows;
}
