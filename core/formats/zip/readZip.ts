/**
 * Reads a zip file that comes from another person. A zip file can be a trap, so the reader refuses all that is not
 * needed.
 *
 *   - A name such as "../../Windows/x" writes out of the folder. Only simple names are accepted.
 *   - A link can lead to any file of the computer. Links are refused.
 *   - A small file can become gigabytes once it is decompressed. There are limits for each file, for their total and
 *     for their number, and a file never takes more memory than the size it gives. Two files cannot use the same bytes
 *     either.
 *   - Two files can have the same name. They are refused, also when only the capitals differ, because Windows sees one
 *     name.
 *   - Encrypted files, other ways to compress and very large archives (ZIP64) are refused.
 *   - A file whose size or checksum is wrong is refused.
 *
 * The reader follows the list at the end of the archive, and checks that the header of each file says the same.
 */

import { crc32, inflateRawSync } from "node:zlib";
import { findUnsafeNameReason } from "./fileNames.ts";
import { END_RECORD, FILE_HEADER, FLAG, LIST_ENTRY, METHOD } from "./zipLayout.ts";

/** A comment can follow the last record of the archive. This is its largest size. */
const COMMENT_LIMIT = 0xffff;
/** With one of these values, the real number is in a ZIP64 record. */
const IN_ZIP64_16 = 0xffff;
const IN_ZIP64_32 = 0xffffffff;
/** An archive made on Unix has the kind of each file. */
const MADE_ON_UNIX = 3;
const FILE_KIND_MASK = 0o170000;
const LINK_KIND = 0o120000;

export interface ZipLimits {
  /** The sizes are in bytes, once decompressed. */
  readonly maximumFileSize: number;
  readonly maximumTotalSize: number;
  readonly maximumFileCount: number;
}

/**
 * The limits for the package of a mod. They are far above the largest mods, but they protect the memory of the
 * computer.
 */
export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maximumFileSize: 128 * 1024 * 1024,
  maximumTotalSize: 512 * 1024 * 1024,
  maximumFileCount: 10_000,
};

/** A file, as the list of the archive describes it. */
interface ZipEntry {
  readonly name: string;
  readonly isLink: boolean;
  readonly flags: number;
  readonly method: number;
  readonly checksum: number;
  readonly compressedSize: number;
  readonly size: number;
  /** Where the header of the file starts. */
  readonly start: number;
}

/** Reads all the files, by name. */
export function readZip(bytes: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = readList(bytes, view, limits);
  checkFolders(entries);
  const fileEntries = entries.filter((entry) => !isFolder(entry));
  fileEntries.forEach(checkEntry);
  checkTogether(fileEntries, limits);
  return new Map(fileEntries.map((entry) => [entry.name, readFile(bytes, view, entry)]));
}

function refuse(name: string, reason: string): never {
  throw new Error(`The zip entry "${name}" is refused: ${reason}.`);
}

/** Where the last record of the archive is. A comment can follow it, so the search starts from the end. */
function findEndRecord(view: DataView): number {
  const last = view.byteLength - END_RECORD.size;
  if (last < 0) {
    throw new Error("This is not a zip file: it is too short.");
  }
  for (let place = last; place >= Math.max(0, last - COMMENT_LIMIT); place--) {
    if (view.getUint32(place, true) === END_RECORD.signature) {
      return place;
    }
  }
  throw new Error("This is not a zip file: it has no end record.");
}

function readList(bytes: Uint8Array, view: DataView, limits: ZipLimits): ZipEntry[] {
  const end = findEndRecord(view);
  const count = view.getUint16(end + 10, true);
  const size = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (count === IN_ZIP64_16 || size === IN_ZIP64_32 || start === IN_ZIP64_32) {
    throw new Error("This zip file uses ZIP64, which is not accepted.");
  }
  if (count > limits.maximumFileCount) {
    throw new Error(`This zip file holds ${count} files; at most ${limits.maximumFileCount} are accepted.`);
  }
  if (start + size > end) {
    throw new Error("This zip file is broken: its file list goes past its end record.");
  }
  const entries: ZipEntry[] = [];
  let place = start;
  for (let index = 0; index < count; index++) {
    if (place + LIST_ENTRY.size > end || view.getUint32(place, true) !== LIST_ENTRY.signature) {
      throw new Error("This zip file is broken: an entry of its file list is missing.");
    }
    const nameSize = view.getUint16(place + 28, true);
    const nameStart = place + LIST_ENTRY.size;
    entries.push(readListEntry(view, place, readName(bytes.subarray(nameStart, nameStart + nameSize))));
    const extraSize = view.getUint16(place + 30, true);
    const commentSize = view.getUint16(place + 32, true);
    place = nameStart + nameSize + extraSize + commentSize;
  }
  return entries;
}

function readListEntry(view: DataView, place: number, name: string): ZipEntry {
  const madeOn = view.getUint16(place + 4, true) >> 8;
  const unixMode = view.getUint32(place + 38, true) >>> 16;
  return {
    name,
    isLink: madeOn === MADE_ON_UNIX && (unixMode & FILE_KIND_MASK) === LINK_KIND,
    flags: view.getUint16(place + 8, true),
    method: view.getUint16(place + 10, true),
    checksum: view.getUint32(place + 16, true),
    compressedSize: view.getUint32(place + 20, true),
    size: view.getUint32(place + 24, true),
    start: view.getUint32(place + 42, true),
  };
}

function readName(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("The zip file is damaged: a file's name in it cannot be read.");
  }
}

/** The list can have folders. They are not needed, because the names of the files give them. */
function isFolder({ name }: ZipEntry): boolean {
  return name.endsWith("/");
}

function checkFolders(entries: readonly ZipEntry[]): void {
  const full = entries.find((entry) => isFolder(entry) && entry.size !== 0);
  if (full !== undefined) {
    refuse(full.name, "a folder entry holds data");
  }
}

/** Refuses a file that is not a simple one. */
function checkEntry({ name, isLink, flags, method, compressedSize, size, start }: ZipEntry): void {
  const unsafe = findUnsafeNameReason(name);
  if (unsafe !== null) {
    refuse(name, unsafe);
  }
  if (isLink) {
    refuse(name, "it is a symbolic link");
  }
  if ((flags & FLAG.encrypted) !== 0) {
    refuse(name, "it is encrypted");
  }
  if (method !== METHOD.stored && method !== METHOD.deflate) {
    refuse(name, `its compression method ${method} is not accepted`);
  }
  if ([compressedSize, size, start].includes(IN_ZIP64_32)) {
    refuse(name, "it uses ZIP64");
  }
}

/** Refuses the files that are too large, that have the same name, or that use the same bytes. */
function checkTogether(entries: readonly ZipEntry[], limits: ZipLimits): void {
  const names = new Set<string>();
  const ranges: { readonly start: number; readonly end: number; readonly name: string }[] = [];
  let total = 0;
  for (const { name, size, start, compressedSize } of entries) {
    if (names.has(name.toLowerCase())) {
      refuse(name, "another entry has the same name (or the same name with other capital letters)");
    }
    names.add(name.toLowerCase());
    if (size > limits.maximumFileSize) {
      refuse(name, `it is ${size} bytes once decompressed; at most ${limits.maximumFileSize} are accepted`);
    }
    total += size;
    if (total > limits.maximumTotalSize) {
      refuse(name, `the files reach more than ${limits.maximumTotalSize} bytes in total`);
    }
    const end = start + FILE_HEADER.size + compressedSize;
    const other = ranges.find((range) => start < range.end && end > range.start);
    if (other !== undefined) {
      refuse(name, `its data overlaps the data of "${other.name}", the trick of "zip bombs"`);
    }
    ranges.push({ start, end: end + new TextEncoder().encode(name).length, name });
  }
}

/** Reads the bytes of a file, and checks that they are the ones that the list describes. */
function readFile(bytes: Uint8Array, view: DataView, entry: ZipEntry): Uint8Array {
  const { name, size, checksum } = entry;
  const data = decompress(storedBytes(bytes, view, entry), entry);
  if (data.length !== size) {
    refuse(name, `it has ${data.length} bytes instead of the declared ${size}`);
  }
  if (crc32(data) !== checksum) {
    refuse(name, "its CRC-32 is wrong (the file is damaged)");
  }
  return data;
}

/** The bytes of a file as the archive has them. The header before them must say the same as the list. */
function storedBytes(bytes: Uint8Array, view: DataView, { name, flags, method, compressedSize, size, start }: ZipEntry): Uint8Array {
  if (start + FILE_HEADER.size > bytes.length || view.getUint32(start, true) !== FILE_HEADER.signature) {
    refuse(name, "its data is not where the file list says");
  }
  const nameStart = start + FILE_HEADER.size;
  const nameSize = view.getUint16(start + 26, true);
  const headerName = readName(bytes.subarray(nameStart, nameStart + nameSize));
  if (headerName !== name) {
    refuse(name, `its data is stored under another name ("${headerName}")`);
  }
  if (view.getUint16(start + 8, true) !== method) {
    refuse(name, "its data does not use the compression method of the file list");
  }
  const hasSizes = (flags & FLAG.sizesAfterData) === 0;
  if (hasSizes && (view.getUint32(start + 18, true) !== compressedSize || view.getUint32(start + 22, true) !== size)) {
    refuse(name, "its sizes differ between its data and the file list");
  }
  const extraSize = view.getUint16(start + 28, true);
  const dataStart = nameStart + nameSize + extraSize;
  if (dataStart + compressedSize > bytes.length) {
    refuse(name, "its data goes past the end of the file");
  }
  return bytes.subarray(dataStart, dataStart + compressedSize);
}

function decompress(stored: Uint8Array, { name, method, size }: ZipEntry): Uint8Array {
  if (method === METHOD.stored) {
    return new Uint8Array(stored);
  }
  try {
    // The limit is the size that the list gives: a file that lies about it cannot take more memory.
    return new Uint8Array(inflateRawSync(stored, { maxOutputLength: Math.max(size, 1) }));
  } catch {
    return refuse(name, "its compressed data is broken, or larger than declared");
  }
}
