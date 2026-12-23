/**
 * The Switch's GPU (Tegra) stores textures in "block linear" order: the image is cut into GOBs (64 bytes × 8 rows)
 * stacked in columns of `blockHeight` GOBs, and the bytes inside a GOB are shuffled. This puts them back in plain row
 * order. For compressed formats, one "element" is a whole compressed block (ASTC or BC: 8 or 16 bytes).
 */

const GOB_WIDTH_BYTES = 64;
const GOB_ROWS = 8;
const GOB_SIZE = GOB_WIDTH_BYTES * GOB_ROWS;

/** Where element (x, y) is in the stored bytes: the GOB it falls in, then its place inside the GOB. */
function storedAddress(x: number, y: number, widthInGobs: number, bytesPerElement: number, blockHeight: number): number {
  const xBytes = x * bytesPerElement;
  const gob =
    Math.floor(y / (GOB_ROWS * blockHeight)) * GOB_SIZE * blockHeight * widthInGobs +
    Math.floor(xBytes / GOB_WIDTH_BYTES) * GOB_SIZE * blockHeight +
    Math.floor((y % (GOB_ROWS * blockHeight)) / GOB_ROWS) * GOB_SIZE;
  // Inside a GOB, 16-byte sectors go: row bit 0, row bit 1, column (16 bytes) bit 0, row bit 2, column bit 1.
  return (
    gob +
    Math.floor((xBytes % 64) / 32) * 256 +
    Math.floor((y % 8) / 4) * 128 +
    Math.floor((xBytes % 32) / 16) * 64 +
    Math.floor((y % 4) / 2) * 32 +
    (y % 2) * 16 +
    (xBytes % 16)
  );
}

/**
 * The block height (in GOBs) of a level `heightInElements` tall, from the texture's: smaller levels use smaller
 * columns, halving while the level fits in half of one.
 */
export function levelBlockHeight(heightInElements: number, blockHeightLog2: number): number {
  let blockHeight = 1 << blockHeightLog2;
  while (blockHeight > 1 && heightInElements <= (blockHeight / 2) * GOB_ROWS) {
    blockHeight /= 2;
  }
  return blockHeight;
}

/**
 * Puts a level's elements back in row order: `widthInElements` × `heightInElements` elements of `bytesPerElement`
 * bytes each, stored with `blockHeight` GOBs per column.
 */
export function deswizzle(
  stored: Uint8Array,
  widthInElements: number,
  heightInElements: number,
  bytesPerElement: number,
  blockHeight: number,
): Uint8Array {
  const widthInGobs = Math.ceil((widthInElements * bytesPerElement) / GOB_WIDTH_BYTES);
  const out = new Uint8Array(widthInElements * heightInElements * bytesPerElement);
  for (let y = 0; y < heightInElements; y++) {
    for (let x = 0; x < widthInElements; x++) {
      const from = storedAddress(x, y, widthInGobs, bytesPerElement, blockHeight);
      const to = (y * widthInElements + x) * bytesPerElement;
      if (from + bytesPerElement <= stored.length) {
        out.set(stored.subarray(from, from + bytesPerElement), to);
      }
    }
  }
  return out;
}

/** The inverse, to build test data: elements in row order, stored block linear. */
export function swizzle(
  plain: Uint8Array,
  widthInElements: number,
  heightInElements: number,
  bytesPerElement: number,
  blockHeight: number,
): Uint8Array {
  const widthInGobs = Math.ceil((widthInElements * bytesPerElement) / GOB_WIDTH_BYTES);
  const rowsOfColumns = Math.ceil(heightInElements / (GOB_ROWS * blockHeight));
  const out = new Uint8Array(rowsOfColumns * widthInGobs * blockHeight * GOB_SIZE);
  for (let y = 0; y < heightInElements; y++) {
    for (let x = 0; x < widthInElements; x++) {
      const to = storedAddress(x, y, widthInGobs, bytesPerElement, blockHeight);
      const from = (y * widthInElements + x) * bytesPerElement;
      out.set(plain.subarray(from, from + bytesPerElement), to);
    }
  }
  return out;
}
