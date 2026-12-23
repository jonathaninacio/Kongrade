/**
 * Decodes BC4 textures: one channel, blocks of 4 × 4 pixels in 8 bytes. A block holds two 8-bit values and one 3-bit
 * index per pixel (48 bits, lowest first, row by row). When the first value is greater than the second, the block has
 * eight values: the two and six even mixes between them; otherwise it has six (the two and four mixes), then 0 and 255.
 * The game uses it for a few opacity textures; the value goes to red, green and blue, and alpha is 255.
 */

/** The eight values of one block. */
export function bc4Palette(first: number, second: number): number[] {
  if (first > second) {
    return [first, second, ...[1, 2, 3, 4, 5, 6].map((step) => Math.round(((7 - step) * first + step * second) / 7))];
  }
  return [first, second, ...[1, 2, 3, 4].map((step) => Math.round(((5 - step) * first + step * second) / 5)), 0, 255];
}

/** Blocks in row order (not the Switch's block linear order) to RGBA, 8 bits per channel. */
export function decodeBc4(blocks: Uint8Array, width: number, height: number): Uint8Array {
  const wide = Math.ceil(width / 4);
  const tall = Math.ceil(height / 4);
  if (blocks.length < wide * tall * 8) {
    throw new Error(`A BC4 texture of ${width} × ${height} needs ${wide * tall * 8} bytes; it has ${blocks.length}.`);
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let blockY = 0; blockY < tall; blockY++) {
    for (let blockX = 0; blockX < wide; blockX++) {
      const at = (blockY * wide + blockX) * 8;
      const palette = bc4Palette(blocks[at] ?? 0, blocks[at + 1] ?? 0);
      let bits = 0n;
      for (let byte = 0; byte < 6; byte++) {
        bits |= BigInt(blocks[at + 2 + byte] ?? 0) << BigInt(8 * byte);
      }
      for (let pixel = 0; pixel < 16; pixel++) {
        const x = blockX * 4 + (pixel % 4);
        const y = blockY * 4 + Math.floor(pixel / 4);
        if (x >= width || y >= height) {
          continue;
        }
        const value = palette[Number((bits >> BigInt(3 * pixel)) & 7n)] ?? 0;
        rgba.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
  }
  return rgba;
}
