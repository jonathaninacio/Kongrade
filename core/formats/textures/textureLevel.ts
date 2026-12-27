/** Reads one level of a texture: its size in pixels, and its blocks row by row. The blocks stay compressed. */

import { levelColumnHeight, rowsFromBlockLinear } from "./blockLinear.ts";
import type { Texture } from "./readBntx.ts";

export interface TextureLevel {
  readonly width: number;
  readonly height: number;
  readonly blocks: Uint8Array;
}

/**
 * Level 0 has the full size, and each next one is twice smaller. A level that the texture does not have gives the
 * nearest one.
 */
export function readTextureLevel(texture: Texture, level: number): TextureLevel {
  const { format, levels, columnHeight } = texture;
  const chosen = nearestLevel(texture, level);
  const width = Math.max(1, texture.width >> chosen);
  const height = Math.max(1, texture.height >> chosen);
  const wide = Math.ceil(width / format.blockWidth);
  const tall = Math.ceil(height / format.blockHeight);
  const grid = { wide, tall, bytesPerBlock: format.bytesPerBlock };
  return { width, height, blocks: rowsFromBlockLinear(levels[chosen] ?? new Uint8Array(), grid, levelColumnHeight(tall, columnHeight)) };
}

/** The number of a level that the texture has, as near as possible to this one. */
export function nearestLevel({ levels }: Texture, level: number): number {
  return Math.min(Math.max(0, level), levels.length - 1);
}
