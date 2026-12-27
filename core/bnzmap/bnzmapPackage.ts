/**
 * Reads and writes a .bnzmap package: a mod in one file, ready to share.
 *
 * A package is a zip file with:
 *   patch.bnzon   the operations of the mod;
 *   assets/...    the files that the author adds, such as pieces of ground. A mod can have none;
 *   preview.png   the picture of the mod. A mod can have none.
 *
 * A package with any other file is refused, so it cannot bring something unexpected. The zip reader also refuses unsafe
 * names, links and files that would become huge.
 */

import { parseBnzon } from "../bnzon/parseBnzon.ts";
import type { BnzonPatch } from "../bnzon/patchTypes.ts";
import { isJsonObject, parseJson } from "../formats/json.ts";
import { DEFAULT_ZIP_LIMITS, readZip, type ZipLimits } from "../formats/zip/readZip.ts";
import { writeZip } from "../formats/zip/writeZip.ts";
import { checkPreview, PREVIEW_ENTRY_NAME } from "./previewPicture.ts";

export const PATCH_ENTRY_NAME = "patch.bnzon";
export const ASSETS_FOLDER = "assets/";

const textDecoder = new TextDecoder("utf-8", { fatal: true });
const textEncoder = new TextEncoder();

/** The files of a package. */
interface PackageFiles {
  /** The text of "patch.bnzon". */
  readonly patchText: string;
  /** The files that the author adds, by their path in "assets/". */
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** The picture of the mod. Null: the package has none. */
  readonly preview: Uint8Array | null;
}

export interface BnzmapPackage extends PackageFiles {
  readonly patch: BnzonPatch;
}

export function readBnzmap(bytes: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): BnzmapPackage {
  const files = readFiles(bytes, limits);
  return { patch: parseBnzon(files.patchText), ...files };
}

/**
 * Reads what a mod says of itself, such as its name and its author, without its operations. It is for a mod made with
 * another version of Kongrade, whose operations cannot be read. Such a mod can be shown in a list, but never installed.
 */
export function readBnzmapHeader(bytes: Uint8Array): Pick<BnzmapPackage, "patch" | "preview"> {
  const { patchText, preview } = readFiles(bytes, DEFAULT_ZIP_LIMITS);
  const json = parseJson(patchText);
  return { patch: parseBnzon(JSON.stringify(isJsonObject(json) ? { ...json, operations: [] } : json)), preview };
}

function readFiles(bytes: Uint8Array, limits: ZipLimits): PackageFiles {
  const entries = readZip(bytes, limits);
  const patchBytes = entries.get(PATCH_ENTRY_NAME);
  if (patchBytes === undefined) {
    throw new Error(`This .bnzmap package has no "${PATCH_ENTRY_NAME}".`);
  }
  const preview = entries.get(PREVIEW_ENTRY_NAME) ?? null;
  if (preview !== null) {
    checkPreview(preview);
  }
  return { patchText: decodePatch(patchBytes), assets: assetsOf(entries), preview };
}

/** The files of "assets/". Stops with an error when the package has a file that it must not have. */
function assetsOf(entries: ReadonlyMap<string, Uint8Array>): Map<string, Uint8Array> {
  const others = [...entries].filter(([name]) => name !== PATCH_ENTRY_NAME && name !== PREVIEW_ENTRY_NAME);
  const unexpected = others.find(([name]) => !name.startsWith(ASSETS_FOLDER));
  if (unexpected !== undefined) {
    throw new Error(
      `This .bnzmap package holds "${unexpected[0]}": only "${PATCH_ENTRY_NAME}", "${PREVIEW_ENTRY_NAME}" and files in "${ASSETS_FOLDER}" are allowed.`,
    );
  }
  return new Map(others.map(([name, data]) => [name.slice(ASSETS_FOLDER.length), data]));
}

function decodePatch(bytes: Uint8Array): string {
  try {
    return textDecoder.decode(bytes);
  } catch {
    throw new Error(`"${PATCH_ENTRY_NAME}" in this .bnzmap package is not UTF-8 text.`);
  }
}

/** Makes a package. The patch and the picture are checked first, so a package is never made with a broken one. */
export function writeBnzmap(patchText: string, assets: ReadonlyMap<string, Uint8Array> = new Map(), preview: Uint8Array | null = null): Uint8Array {
  parseBnzon(patchText);
  if (preview !== null) {
    checkPreview(preview);
  }
  return writeZip(
    new Map([
      [PATCH_ENTRY_NAME, textEncoder.encode(patchText)],
      ...(preview === null ? [] : [[PREVIEW_ENTRY_NAME, preview] as const]),
      ...[...assets].map(([name, data]) => [`${ASSETS_FOLDER}${name}`, data] as const),
    ]),
  );
}
