/**
 * The Export environment's work: one .bnzmap package in
 * memory (imported from a .bnzmap), its files listed (patch.bnzon first, then the author's files of "assets/"), its
 * patch's details (name, author, version, description…) changed in place, kept in the session and exported as the
 * package to share.
 *
 * Plain data, without dependencies on the window (tests/viewer/exportPackage.test.ts).
 */

import { ASSETS_FOLDER, PATCH_ENTRY_NAME, PREVIEW_ENTRY_NAME, readBnzmap, writeBnzmap } from "../../core/bnzmap/bnzmapPackage.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { remixCreditOf, withPatchDetails, withRemix, type PatchDetails } from "../../core/bnzon/patchHeader.ts";
import type { ExportFile, ExportFileKind, ExportView } from "./exportTypes.ts";
import type { ExportSession } from "./editorSession.ts";

export type { ExportFile, ExportFileKind, ExportView } from "./exportTypes.ts";

/** A package being prepared: its patch's text and the author's files (by their path below "assets/"). */
export interface ExportPackage {
  readonly patchText: string;
  readonly assets: ReadonlyMap<string, Uint8Array>;
  /** The picture of the sublayer ("preview.png"); absent: none. */
  readonly preview?: Uint8Array;
}

/** The kind of a file, by its name's ending. */
export function exportFileKind(name: string): ExportFileKind {
  const lower = name.toLowerCase();
  if (lower.endsWith(".bnzon")) {
    return "bnzon";
  }
  if (lower.endsWith(".vgeob")) {
    return "vgeob";
  }
  if (/\.(png|jpe?g|gif|webp|bmp)$/.test(lower)) {
    return "image";
  }
  if (/\.(json|txt|md|csv|yaml|yml)$/.test(lower)) {
    return "text";
  }
  return "other";
}

/** A .bnzmap file read as a package (its checks: core/bnzmap/bnzmapPackage.ts). */
export function readExportPackage(bytes: Uint8Array): ExportPackage {
  const { patchText, assets, preview } = readBnzmap(bytes);
  return { patchText, assets, ...(preview === null ? {} : { preview }) };
}

/**
 * A .bnzmap imported into the editor, to take it up again: it becomes a remix, crediting the
 * creation as it was (its details, and its own credit when it was a remix already). Its details stay as they were
 * until the new author changes them.
 */
export function importedPackage(bytes: Uint8Array): ExportPackage {
  const read = readExportPackage(bytes);
  return { ...read, patchText: withRemix(read.patchText, remixCreditOf(parseBnzon(read.patchText))) };
}

/** The package as a .bnzmap file. */
export function exportPackageBytes(exported: ExportPackage): Uint8Array {
  return writeBnzmap(exported.patchText, exported.assets, exported.preview ?? null);
}

/** The package with its preview changed (null: none). */
export function withExportPreview(exported: ExportPackage, preview: Uint8Array | null): ExportPackage {
  const { preview: _old, ...rest } = exported;
  return preview === null ? rest : { ...rest, preview };
}

/** The package's files: patch.bnzon first, then the author's files by name. */
export function exportFiles(exported: ExportPackage): ExportFile[] {
  const patch: ExportFile = { name: PATCH_ENTRY_NAME, size: new TextEncoder().encode(exported.patchText).length, kind: "bnzon" };
  const assets = [...exported.assets]
    .map(([name, data]): ExportFile => ({ name: `${ASSETS_FOLDER}${name}`, size: data.length, kind: exportFileKind(name) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const preview: ExportFile[] = exported.preview === undefined ? [] : [{ name: PREVIEW_ENTRY_NAME, size: exported.preview.length, kind: "image" }];
  return [patch, ...preview, ...assets];
}

/** The bytes of one of the package's files, by its full name (null: no such file). */
export function exportFileBytes(exported: ExportPackage, name: string): Uint8Array | null {
  if (name === PATCH_ENTRY_NAME) {
    return new TextEncoder().encode(exported.patchText);
  }
  if (name === PREVIEW_ENTRY_NAME) {
    return exported.preview ?? null;
  }
  return name.startsWith(ASSETS_FOLDER) ? (exported.assets.get(name.slice(ASSETS_FOLDER.length)) ?? null) : null;
}

/** The package with its patch's details changed (only those header values are rewritten: core/bnzon/patchHeader.ts). */
export function withExportDetails(exported: ExportPackage, details: PatchDetails): ExportPackage {
  return { ...exported, patchText: withPatchDetails(exported.patchText, details) };
}

/** What the window shows of a package imported from the file `fileName`. */
export function exportView(exported: ExportPackage, fileName: string): ExportView {
  const patch = parseBnzon(exported.patchText);
  const { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes } = patch;
  return {
    fileName,
    files: exportFiles(exported),
    patchText: exported.patchText,
    details: { name, layerCount, sublayerNames, author, version, description, contact, website, releaseNotes },
    map: patch.map,
    scenarios: patch.scenarios,
    remix: patch.remix,
  };
}

/** The package as the session keeps it (editor/viewer/editorSession.ts): its files' bytes in base64. */
export function exportSessionOf(exported: ExportPackage, fileName: string): ExportSession {
  return {
    name: fileName,
    patchText: exported.patchText,
    assets: Object.fromEntries([...exported.assets].map(([path, data]) => [path, Buffer.from(data).toString("base64")])),
    ...(exported.preview === undefined ? {} : { preview: Buffer.from(exported.preview).toString("base64") }),
  };
}

/** The package a session kept, checked as a package read from a .bnzmap (its patch above all). */
export function exportPackageOf(session: ExportSession): ExportPackage {
  const assets = new Map(Object.entries(session.assets).map(([path, data]) => [path, new Uint8Array(Buffer.from(data, "base64"))]));
  const preview = session.preview === undefined ? null : new Uint8Array(Buffer.from(session.preview, "base64"));
  return readExportPackage(writeBnzmap(session.patchText, assets, preview));
}
