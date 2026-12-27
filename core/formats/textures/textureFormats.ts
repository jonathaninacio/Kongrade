/**
 * The ways to compress a texture that the game uses. A compressed texture is made of small blocks of pixels. All the
 * blocks of a format have the same number of bytes.
 */

export type TextureFormatKind = "astc" | "bc1" | "bc2" | "bc3" | "bc4" | "bc5" | "bc6" | "bc7" | "rgba8" | "other";

export interface TextureFormat {
  readonly kind: TextureFormatKind;
  /** True: it has the usual colours of a screen. */
  readonly srgb: boolean;
  /** The size of a block, in pixels. It is 1 for a texture that is not compressed. */
  readonly blockWidth: number;
  readonly blockHeight: number;
  readonly bytesPerBlock: number;
}

/**
 * The game says a format with a number: the kind of the format in the high byte, and the kind of its colours in the low
 * byte.
 */
const SRGB = 6;

/** The size of the blocks of each ASTC format, in pixels. They always have 16 bytes. */
const ASTC_BLOCKS: ReadonlyMap<number, readonly [number, number]> = new Map([
  [0x2d, [4, 4]],
  [0x2e, [5, 4]],
  [0x2f, [5, 5]],
  [0x30, [6, 5]],
  [0x31, [6, 6]],
  [0x32, [8, 5]],
  [0x33, [8, 6]],
  [0x34, [8, 8]],
  [0x35, [10, 5]],
  [0x36, [10, 6]],
  [0x37, [10, 8]],
  [0x38, [10, 10]],
  [0x39, [12, 10]],
  [0x3a, [12, 12]],
]);
const ASTC_BLOCK_BYTES = 16;

/** The other formats, with the size of their blocks in bytes. */
const BC_FORMATS: ReadonlyMap<number, { readonly kind: TextureFormatKind; readonly bytesPerBlock: number }> = new Map([
  [0x1a, { kind: "bc1", bytesPerBlock: 8 }],
  [0x1b, { kind: "bc2", bytesPerBlock: 16 }],
  [0x1c, { kind: "bc3", bytesPerBlock: 16 }],
  [0x1d, { kind: "bc4", bytesPerBlock: 8 }],
  [0x1e, { kind: "bc5", bytesPerBlock: 16 }],
  [0x1f, { kind: "bc6", bytesPerBlock: 16 }],
  [0x20, { kind: "bc7", bytesPerBlock: 16 }],
]);
/** The size of the blocks of all these formats, in pixels, on each side. */
const BC_BLOCK_SIDE = 4;

/** Four bytes for each pixel: red, green, blue and opacity. */
const PLAIN_FORMAT = 0x0b;

export function textureFormatOf(code: number): TextureFormat {
  const formatCode = code >> 8;
  const srgb = (code & 0xff) === SRGB;
  const astc = ASTC_BLOCKS.get(formatCode);
  if (astc !== undefined) {
    return { kind: "astc", srgb, blockWidth: astc[0], blockHeight: astc[1], bytesPerBlock: ASTC_BLOCK_BYTES };
  }
  const bc = BC_FORMATS.get(formatCode);
  if (bc !== undefined) {
    return { ...bc, srgb, blockWidth: BC_BLOCK_SIDE, blockHeight: BC_BLOCK_SIDE };
  }
  return { kind: formatCode === PLAIN_FORMAT ? "rgba8" : "other", srgb, blockWidth: 1, blockHeight: 1, bytesPerBlock: 4 };
}
