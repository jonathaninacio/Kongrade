/**
 * Reads a BNTX texture file (the game's textures, "Tex/<name>.bntx.zs" once decompressed): its name, pixel format,
 * size and the stored bytes of each level of detail. The bytes are kept as stored: in the Switch's "block linear"
 * order (see tegraSwizzle.ts) and compressed (ASTC, BC…); nothing is decoded here.
 *
 * Layout (little-endian): the file header, then a texture container whose count is at 0x24 and whose table of
 * texture descriptions ("BRTI") is at the 64-bit offset at 0x28. In a BRTI: the number of levels at +0x16, the format
 * at +0x1C (high byte: the kind, low byte: UNORM 1 / sRGB 6…), width +0x24, height +0x28, the block height (log 2, in
 * GOBs) at +0x34, the size of all levels at +0x50, the name at the 64-bit offset at +0x60, and the table of the levels'
 * offsets at the 64-bit offset at +0x70.
 */

export type BntxFormatKind = "astc" | "bc1" | "bc2" | "bc3" | "bc4" | "bc5" | "bc6" | "bc7" | "rgba8" | "other";

export interface BntxFormat {
  readonly kind: BntxFormatKind;
  /** The raw code, for messages. */
  readonly code: number;
  readonly srgb: boolean;
  /** Pixels per block (1 × 1 for plain formats). */
  readonly blockWidth: number;
  readonly blockHeight: number;
  /** Bytes per block (per pixel for plain formats). */
  readonly bytesPerBlock: number;
}

export interface BntxTexture {
  readonly name: string;
  readonly format: BntxFormat;
  readonly width: number;
  readonly height: number;
  /** log2 of the block height of level 0, in GOBs (groups of 8 rows of blocks). */
  readonly blockHeightLog2: number;
  /** The stored bytes of each level, level 0 first. */
  readonly levels: readonly Uint8Array[];
}

const ASTC_BLOCKS: Readonly<Record<number, readonly [number, number]>> = {
  0x2d: [4, 4], 0x2e: [5, 4], 0x2f: [5, 5], 0x30: [6, 5], 0x31: [6, 6], 0x32: [8, 5], 0x33: [8, 6], 0x34: [8, 8],
  0x35: [10, 5], 0x36: [10, 6], 0x37: [10, 8], 0x38: [10, 10], 0x39: [12, 10], 0x3a: [12, 12],
};
const BC_KINDS: Readonly<Record<number, { kind: BntxFormatKind; bytes: number }>> = {
  0x1a: { kind: "bc1", bytes: 8 }, 0x1b: { kind: "bc2", bytes: 16 }, 0x1c: { kind: "bc3", bytes: 16 },
  0x1d: { kind: "bc4", bytes: 8 }, 0x1e: { kind: "bc5", bytes: 16 }, 0x1f: { kind: "bc6", bytes: 16 },
  0x20: { kind: "bc7", bytes: 16 },
};
const SRGB_TYPE = 6;

export function bntxFormat(code: number): BntxFormat {
  const kindCode = code >> 8;
  const srgb = (code & 0xff) === SRGB_TYPE;
  const astc = ASTC_BLOCKS[kindCode];
  if (astc !== undefined) {
    return { kind: "astc", code, srgb, blockWidth: astc[0], blockHeight: astc[1], bytesPerBlock: 16 };
  }
  const bc = BC_KINDS[kindCode];
  if (bc !== undefined) {
    return { kind: bc.kind, code, srgb, blockWidth: 4, blockHeight: 4, bytesPerBlock: bc.bytes };
  }
  if (kindCode === 0x0b) {
    return { kind: "rgba8", code, srgb, blockWidth: 1, blockHeight: 1, bytesPerBlock: 4 };
  }
  return { kind: "other", code, srgb, blockWidth: 1, blockHeight: 1, bytesPerBlock: 4 };
}

/** Reads the first texture of a BNTX file. */
export function readBntx(bytes: Uint8Array): BntxTexture {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(...bytes.subarray(0, 4));
  if (magic !== "BNTX") {
    throw new Error(`This is not a BNTX file: it starts with "${magic}".`);
  }
  const offset = (at: number): number => {
    const value = Number(view.getBigUint64(at, true));
    if (value <= 0 || value >= bytes.length) {
      throw new Error(`This BNTX file points outside itself (offset ${value} at ${at}).`);
    }
    return value;
  };
  if (view.getUint32(0x24, true) < 1) {
    throw new Error("This BNTX file holds no texture.");
  }
  const info = offset(offset(0x28));
  if (String.fromCharCode(...bytes.subarray(info, info + 4)) !== "BRTI") {
    throw new Error("This BNTX file has no texture description where it says.");
  }
  const levelCount = view.getUint16(info + 0x16, true);
  const format = bntxFormat(view.getUint32(info + 0x1c, true));
  const width = view.getUint32(info + 0x24, true);
  const height = view.getUint32(info + 0x28, true);
  const blockHeightLog2 = view.getUint32(info + 0x34, true) & 7;
  const imageSize = view.getUint32(info + 0x50, true);
  const nameAt = offset(info + 0x60);
  const nameLength = view.getUint16(nameAt, true);
  const name = new TextDecoder().decode(bytes.subarray(nameAt + 2, nameAt + 2 + nameLength));
  const table = offset(info + 0x70);
  const starts = Array.from({ length: levelCount }, (_, level) => offset(table + 8 * level));
  const first = starts[0] ?? 0;
  const levels = starts.map((start, level) => bytes.subarray(start, starts[level + 1] ?? first + imageSize));
  return { name, format, width, height, blockHeightLog2, levels };
}
