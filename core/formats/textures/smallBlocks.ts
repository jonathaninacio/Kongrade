/** Draws the pictures of the formats BC1 and BC4. Their blocks have 4 × 4 pixels and 8 bytes. */

const BLOCK_SIDE = 4;
const BLOCK_BYTES = 8;

/** Red, green, blue and opacity, from 0 to 255. */
export type Colour = readonly [number, number, number, number];

/** Reads a block, and gives the colour of each of its 16 pixels, row by row. */
export type BlockReader = (block: DataView) => (pixel: number) => Colour;

/** Gives 4 bytes for each pixel, row by row. */
export function drawSmallBlocks(format: string, blocks: Uint8Array, width: number, height: number, readBlock: BlockReader): Uint8Array {
  const wide = Math.ceil(width / BLOCK_SIDE);
  const tall = Math.ceil(height / BLOCK_SIDE);
  const size = wide * tall * BLOCK_BYTES;
  if (blocks.length < size) {
    throw new Error(`A ${format} texture of ${width} × ${height} needs ${size} bytes; it has ${blocks.length}.`);
  }
  const pixels = new Uint8Array(4 * width * height);
  for (let index = 0; index < wide * tall; index++) {
    const colourOf = readBlock(new DataView(blocks.buffer, blocks.byteOffset + index * BLOCK_BYTES, BLOCK_BYTES));
    const left = (index % wide) * BLOCK_SIDE;
    const top = Math.floor(index / wide) * BLOCK_SIDE;
    // The last blocks can go past the edges of the picture.
    for (let y = top; y < Math.min(top + BLOCK_SIDE, height); y++) {
      for (let x = left; x < Math.min(left + BLOCK_SIDE, width); x++) {
        pixels.set(colourOf((y - top) * BLOCK_SIDE + (x - left)), 4 * (y * width + x));
      }
    }
  }
  return pixels;
}
