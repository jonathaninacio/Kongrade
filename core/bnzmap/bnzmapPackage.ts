/**
 * The .bnzmap package: a zip file that holds a map creation, ready to share.
 *
 * Fixed structure:
 *   patch.bnzon   the operations (required);
 *   assets/...    the author's own files (voxel pieces, source models...), optional;
 *   preview.png   the picture of the sublayer, optional (Kongrade Patcher shows it on the mod's card; its size, 275 × 154,
 *                 is the one the game shows a save's picture at).
 * Any other entry is refused, so a package cannot carry unexpected files. The zip reader already refuses unsafe names,
 * links, "zip bombs" and damaged data (see `core/formats/zip.ts`).
 */

import { readZip, writeZip, DEFAULT_ZIP_LIMITS, type ZipLimits } from "../formats/zip.ts";
import { parseBnzon } from "../bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../bnzon/bnzonTypes.ts";

export const PATCH_ENTRY_NAME = "patch.bnzon";
export const ASSETS_FOLDER = "assets/";
export const PREVIEW_ENTRY_NAME = "preview.png";
/** A preview is a PNG of at most this many bytes. */
export const PREVIEW_MAX_BYTES = 4 * 1024 * 1024;
/** The most points on each side of a preview (the editor's own are 275 × 154). */
export const PREVIEW_MAX_SIDE = 4096;
/** "IHDR", the first part of every PNG: the picture's size. */
const PNG_FIRST_CHUNK = 0x49484452;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Throws when `bytes` is not a PNG a package may hold as its preview. */
export function checkPreview(bytes: Uint8Array): void {
  if (bytes.length > PREVIEW_MAX_BYTES) {
    throw new Error(`The preview is too large (${bytes.length} bytes; at most ${PREVIEW_MAX_BYTES}).`);
  }
  if (bytes.length < PNG_SIGNATURE.length || PNG_SIGNATURE.some((value, index) => bytes[index] !== value)) {
    throw new Error(`"${PREVIEW_ENTRY_NAME}" must be a PNG picture.`);
  }
  // A PNG starts with its size: a small file can hold a picture of billions of points, which would freeze the window.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const isHeader = bytes.length >= 24 && view.getUint32(8) === 13 && view.getUint32(12) === PNG_FIRST_CHUNK;
  const [width, height] = isHeader ? [view.getUint32(16), view.getUint32(20)] : [0, 0];
  if (width < 1 || height < 1 || width > PREVIEW_MAX_SIDE || height > PREVIEW_MAX_SIDE) {
    throw new Error(`The preview must be a picture of 1 to ${PREVIEW_MAX_SIDE} points on each side.`);
  }
}

const textDecoder = new TextDecoder("utf-8", { fatal: true });
const textEncoder = new TextEncoder();

export interface BnzmapPackage {
  readonly patch: BnzonPatch;
  /** The text of patch.bnzon, as it is in the package. */
  readonly patchText: string;
  /** The author's files, by their path below "assets/". */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** The picture of the sublayer ("preview.png"), or null. */
  readonly preview: Uint8Array | null;
}

/** The entries of a package, checked; its patch is not read yet. */
function readEntries(bytes: Uint8Array, limits: ZipLimits): Omit<BnzmapPackage, "patch"> {
  const entries = readZip(bytes, limits);
  const patchBytes = entries.get(PATCH_ENTRY_NAME);
  if (patchBytes === undefined) {
    throw new Error(`This .bnzmap package has no "${PATCH_ENTRY_NAME}".`);
  }
  const assets = new Map<string, Uint8Array>();
  let preview: Uint8Array | null = null;
  for (const [name, data] of entries) {
    if (name === PATCH_ENTRY_NAME) {
      continue;
    }
    if (name === PREVIEW_ENTRY_NAME) {
      checkPreview(data);
      preview = data;
      continue;
    }
    if (!name.startsWith(ASSETS_FOLDER)) {
      throw new Error(`This .bnzmap package holds "${name}": only "${PATCH_ENTRY_NAME}", "${PREVIEW_ENTRY_NAME}" and files in "assets/" are allowed.`);
    }
    assets.set(name.slice(ASSETS_FOLDER.length), data);
  }
  let patchText: string;
  try {
    patchText = textDecoder.decode(patchBytes);
  } catch {
    throw new Error(`"${PATCH_ENTRY_NAME}" in this .bnzmap package is not UTF-8 text.`);
  }
  return { patchText, assets, preview };
}

export function readBnzmap(bytes: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): BnzmapPackage {
  const entries = readEntries(bytes, limits);
  return { patch: parseBnzon(entries.patchText), ...entries };
}

/**
 * What a package says of itself (name, author, map…) and its preview, its operations left out: to name a mod made for
 * another version of Kongrade, whose operations cannot be read. Never to install it.
 */
export function readBnzmapHeader(bytes: Uint8Array): Pick<BnzmapPackage, "patch" | "preview"> {
  const { patchText, preview } = readEntries(bytes, DEFAULT_ZIP_LIMITS);
  const json = JSON.parse(patchText) as Record<string, unknown>;
  return { patch: parseBnzon(JSON.stringify({ ...json, operations: [] })), preview };
}

/** Builds a package. The patch text is checked first, so a broken patch is never packed. */
export function writeBnzmap(patchText: string, assets: ReadonlyMap<string, Uint8Array> = new Map(), preview: Uint8Array | null = null): Uint8Array {
  parseBnzon(patchText);
  const entries = new Map<string, Uint8Array>([[PATCH_ENTRY_NAME, textEncoder.encode(patchText)]]);
  if (preview !== null) {
    checkPreview(preview);
    entries.set(PREVIEW_ENTRY_NAME, preview);
  }
  for (const [name, data] of assets) {
    entries.set(`${ASSETS_FOLDER}${name}`, data);
  }
  return writeZip(entries);
}
