/**
 * Decodes BC1 textures (also called DXT1): blocks of 4 × 4 pixels in 8 bytes. A block holds two colours (16 bits each,
 * 5 bits red, 6 green, 5 blue) and one 2-bit index per pixel, row by row. When the first colour is greater than the
 * second, the block has four colours: the two, and two mixes (2/3 + 1/3 and 1/3 + 2/3); otherwise it has three: the
 * two, their half mix, and a transparent black.
 */

function expand565(value: number): [number, number, number] {
  const red = (value >> 11) & 0x1f;
  const green = (value >> 5) & 0x3f;
  const blue = value & 0x1f;
  return [(red << 3) | (red >> 2), (green << 2) | (green >> 4), (blue << 3) | (blue >> 2)];
}

/** The four RGBA colours of one block. */
export function bc1Palette(first: number, second: number): number[][] {
  const a = expand565(first);
  const b = expand565(second);
  if (first > second) {
    return [
      [...a, 255],
      [...b, 255],
      [0, 1, 2].map((channel) => Math.round(((a[channel] ?? 0) * 2 + (b[channel] ?? 0)) / 3)).concat(255),
      [0, 1, 2].map((channel) => Math.round(((a[channel] ?? 0) + (b[channel] ?? 0) * 2) / 3)).concat(255),
    ];
  }
  return [
    [...a, 255],
    [...b, 255],
    [0, 1, 2].map((channel) => Math.round(((a[channel] ?? 0) + (b[channel] ?? 0)) / 2)).concat(255),
    [0, 0, 0, 0],
  ];
}

/** Blocks in row order (not the Switch's block linear order) to RGBA, 8 bits per channel. */
export function decodeBc1(blocks: Uint8Array, width: number, height: number): Uint8Array {
  const wide = Math.ceil(width / 4);
  const tall = Math.ceil(height / 4);
  if (blocks.length < wide * tall * 8) {
    throw new Error(`A BC1 texture of ${width} × ${height} needs ${wide * tall * 8} bytes; it has ${blocks.length}.`);
  }
  const view = new DataView(blocks.buffer, blocks.byteOffset, blocks.byteLength);
  const rgba = new Uint8Array(width * height * 4);
  for (let blockY = 0; blockY < tall; blockY++) {
    for (let blockX = 0; blockX < wide; blockX++) {
      const at = (blockY * wide + blockX) * 8;
      const palette = bc1Palette(view.getUint16(at, true), view.getUint16(at + 2, true));
      const indices = view.getUint32(at + 4, true);
      for (let row = 0; row < 4; row++) {
        for (let column = 0; column < 4; column++) {
          const x = blockX * 4 + column;
          const y = blockY * 4 + row;
          if (x >= width || y >= height) {
            continue;
          }
          const color = palette[(indices >> (2 * (row * 4 + column))) & 3] ?? [0, 0, 0, 0];
          rgba.set(color, (y * width + x) * 4);
        }
      }
    }
  }
  return rgba;
}
