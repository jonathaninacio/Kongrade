/**
 * A small zip reader and writer, without dependency, made to read files that come from strangers safely.
 *
 * Zip layout: for each file, a local header, then its data (stored, or compressed with "deflate"); then a central
 * directory that lists every file again with the offset of its local header; then an end record that says where the
 * central directory is. The reader trusts the central directory, and checks that each local header agrees with it.
 *
 * Known attacks on zip files, and what the reader does against each:
 *   - "zip slip": a name such as "../../Windows/x" or "C:/x" writes outside the target folder → refused (only plain
 *     relative names with "/" separators and no "." or ".." part are accepted);
 *   - links: an entry marked as a symbolic link can point anywhere → refused;
 *   - "zip bomb": a small file that inflates to gigabytes. Deflate cannot inflate more than about 1 032 times, so a
 *     bomb either declares huge sizes (→ limits on each file, on the total and on the number of files; decompression
 *     never goes past the declared size) or makes many entries point to the same compressed data (→ entries whose data
 *     overlap are refused);
 *   - two entries with the same name (or names that differ only by case, which Windows treats as the same) → refused;
 *   - encrypted entries, unknown compression methods, ZIP64 → refused;
 *   - a wrong CRC-32 or size → refused.
 */

import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const END_RECORD_SIGNATURE = 0x06054b50;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const END_RECORD_SIZE = 22;
/** The end record can be followed by a comment of up to 65 535 bytes. */
const MAXIMUM_COMMENT_SIZE = 0xffff;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;
/** General purpose flags: bit 0 = encrypted, bit 3 = sizes after the data, bit 11 = names in UTF-8. */
const FLAG_ENCRYPTED = 0x0001;
const FLAG_DATA_DESCRIPTOR = 0x0008;
const FLAG_UTF8_NAMES = 0x0800;
/** "Version made by" high byte 3 = Unix: the external attributes then hold a Unix file mode. */
const MADE_BY_UNIX = 3;
const UNIX_FILE_TYPE_MASK = 0o170000;
const UNIX_SYMBOLIC_LINK = 0o120000;
const VERSION_NEEDED = 20;
/** Values that mean "see the ZIP64 record": this reader does not accept ZIP64 archives. */
const ZIP64_MARKER_32 = 0xffffffff;
const ZIP64_MARKER_16 = 0xffff;

export interface ZipLimits {
  /** Largest size of one file once decompressed, in bytes. */
  readonly maximumFileSize: number;
  /** Largest total size of all files once decompressed, in bytes. */
  readonly maximumTotalSize: number;
  readonly maximumFileCount: number;
}

/**
 * Default limits for map packages. A package holds a patch and the author's own voxel pieces: the largest piece made
 * so far (the mountain) is under 2 MB once decompressed, so these limits leave a lot of room for sculpted pieces while
 * keeping the memory a hostile package can take under control.
 */
export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maximumFileSize: 128 * 1024 * 1024,
  maximumTotalSize: 512 * 1024 * 1024,
  maximumFileCount: 10_000,
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: true });

/** The name of a file in the zip. */
function readName(bytes: Uint8Array): string {
  try {
    return textDecoder.decode(bytes);
  } catch {
    throw new Error("The zip file is damaged: a file's name in it cannot be read.");
  }
}

/** A Windows-reserved name: the system treats "con", "nul"… as devices, whatever the extension. */
const RESERVED_WINDOWS_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
/** Characters that Windows refuses in file names, and control characters. */
const FORBIDDEN_NAME_CHARACTERS = /[<>:"|?*\\\u0000-\u001f]/;

/** Returns why a name is not safe as a path inside the target folder, or null when it is safe. */
export function findUnsafeNameReason(name: string): string | null {
  if (name === "") {
    return "the name is empty";
  }
  if (name.startsWith("/")) {
    return "the name is an absolute path";
  }
  if (FORBIDDEN_NAME_CHARACTERS.test(name)) {
    return "the name holds a character that is not allowed (such as \\, : or a control character)";
  }
  for (const part of name.split("/")) {
    if (part === "" || part === "." || part === "..") {
      return 'the name holds an empty, "." or ".." part';
    }
    if (RESERVED_WINDOWS_NAME.test(part)) {
      return `"${part}" is a name that Windows reserves`;
    }
    if (part.endsWith(".") || part.endsWith(" ")) {
      return "a part of the name ends with a dot or a space, which Windows removes";
    }
  }
  return null;
}

export function writeZip(files: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const chunks: Uint8Array[] = [];
  const centralHeaders: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of [...files.entries()].sort(([first], [second]) => (first < second ? -1 : 1))) {
    const reason = findUnsafeNameReason(name);
    if (reason !== null) {
      throw new Error(`Cannot write "${name}" in a zip file: ${reason}.`);
    }
    const nameBytes = textEncoder.encode(name);
    const compressed = new Uint8Array(deflateRawSync(data));
    const useDeflate = compressed.length < data.length;
    const stored = useDeflate ? compressed : data;
    const checksum = crc32(data);
    const local = new Uint8Array(LOCAL_HEADER_SIZE + nameBytes.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, LOCAL_HEADER_SIGNATURE, true);
    localView.setUint16(4, VERSION_NEEDED, true);
    localView.setUint16(6, FLAG_UTF8_NAMES, true);
    localView.setUint16(8, useDeflate ? METHOD_DEFLATE : METHOD_STORED, true);
    localView.setUint32(14, checksum, true);
    localView.setUint32(18, stored.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, LOCAL_HEADER_SIZE);
    chunks.push(local, stored);

    const central = new Uint8Array(CENTRAL_HEADER_SIZE + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, CENTRAL_HEADER_SIGNATURE, true);
    centralView.setUint16(4, VERSION_NEEDED, true);
    centralView.setUint16(6, VERSION_NEEDED, true);
    centralView.setUint16(8, FLAG_UTF8_NAMES, true);
    centralView.setUint16(10, useDeflate ? METHOD_DEFLATE : METHOD_STORED, true);
    centralView.setUint32(16, checksum, true);
    centralView.setUint32(20, stored.length, true);
    centralView.setUint32(24, data.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, CENTRAL_HEADER_SIZE);
    centralHeaders.push(central);
    offset += local.length + stored.length;
  }
  const centralSize = centralHeaders.reduce((total, header) => total + header.length, 0);
  const end = new Uint8Array(END_RECORD_SIZE);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, END_RECORD_SIGNATURE, true);
  endView.setUint16(8, centralHeaders.length, true);
  endView.setUint16(10, centralHeaders.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return new Uint8Array(Buffer.concat([...chunks, ...centralHeaders, end]));
}

function findEndRecord(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - END_RECORD_SIZE - MAXIMUM_COMMENT_SIZE);
  for (let position = view.byteLength - END_RECORD_SIZE; position >= lowest; position--) {
    if (view.getUint32(position, true) === END_RECORD_SIGNATURE) {
      return position;
    }
  }
  throw new Error("This is not a zip file: it has no end record.");
}

export function readZip(bytes: Uint8Array, limits: ZipLimits = DEFAULT_ZIP_LIMITS): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < END_RECORD_SIZE) {
    throw new Error("This is not a zip file: it is too short.");
  }
  const end = findEndRecord(view);
  const entryCount = view.getUint16(end + 10, true);
  const centralSize = view.getUint32(end + 12, true);
  const centralOffset = view.getUint32(end + 16, true);
  if (entryCount === ZIP64_MARKER_16 || centralOffset === ZIP64_MARKER_32 || centralSize === ZIP64_MARKER_32) {
    throw new Error("This zip file uses ZIP64, which is not accepted.");
  }
  if (entryCount > limits.maximumFileCount) {
    throw new Error(`This zip file holds ${entryCount} files; at most ${limits.maximumFileCount} are accepted.`);
  }
  if (centralOffset + centralSize > end) {
    throw new Error("This zip file is broken: its file list goes past its end record.");
  }
  const files = new Map<string, Uint8Array>();
  const lowerCaseNames = new Set<string>();
  /** The byte ranges of the entries' data, to refuse entries that share data. */
  const usedRanges: { start: number; end: number; name: string }[] = [];
  let totalSize = 0;
  let position = centralOffset;
  for (let index = 0; index < entryCount; index++) {
    if (position + CENTRAL_HEADER_SIZE > end || view.getUint32(position, true) !== CENTRAL_HEADER_SIGNATURE) {
      throw new Error("This zip file is broken: an entry of its file list is missing.");
    }
    const madeBy = view.getUint16(position + 4, true);
    const flags = view.getUint16(position + 8, true);
    const method = view.getUint16(position + 10, true);
    const checksum = view.getUint32(position + 16, true);
    const compressedSize = view.getUint32(position + 20, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const extraLength = view.getUint16(position + 30, true);
    const commentLength = view.getUint16(position + 32, true);
    const externalAttributes = view.getUint32(position + 38, true);
    const localOffset = view.getUint32(position + 42, true);
    const name = readName(bytes.subarray(position + CENTRAL_HEADER_SIZE, position + CENTRAL_HEADER_SIZE + nameLength));
    position += CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength;

    const refuse = (reason: string): never => {
      throw new Error(`The zip entry "${name}" is refused: ${reason}.`);
    };
    if (name.endsWith("/")) {
      if (size !== 0) {
        refuse("a folder entry holds data");
      }
      continue; // folders are only implied by the file names
    }
    const unsafe = findUnsafeNameReason(name);
    if (unsafe !== null) {
      refuse(unsafe);
    }
    if (madeBy >> 8 === MADE_BY_UNIX && ((externalAttributes >>> 16) & UNIX_FILE_TYPE_MASK) === UNIX_SYMBOLIC_LINK) {
      refuse("it is a symbolic link");
    }
    if ((flags & FLAG_ENCRYPTED) !== 0) {
      refuse("it is encrypted");
    }
    if (method !== METHOD_STORED && method !== METHOD_DEFLATE) {
      refuse(`its compression method ${method} is not accepted`);
    }
    if (compressedSize === ZIP64_MARKER_32 || size === ZIP64_MARKER_32 || localOffset === ZIP64_MARKER_32) {
      refuse("it uses ZIP64");
    }
    if (lowerCaseNames.has(name.toLowerCase())) {
      refuse("another entry has the same name (or the same name with other capital letters)");
    }
    lowerCaseNames.add(name.toLowerCase());
    if (size > limits.maximumFileSize) {
      refuse(`it is ${size} bytes once decompressed; at most ${limits.maximumFileSize} are accepted`);
    }
    totalSize += size;
    if (totalSize > limits.maximumTotalSize) {
      refuse(`the files reach more than ${limits.maximumTotalSize} bytes in total`);
    }
    const overlapping = usedRanges.find((range) => localOffset < range.end && localOffset + LOCAL_HEADER_SIZE + compressedSize > range.start);
    if (overlapping !== undefined) {
      refuse(`its data overlaps the data of "${overlapping.name}", the trick of "zip bombs"`);
    }
    usedRanges.push({ start: localOffset, end: localOffset + LOCAL_HEADER_SIZE + nameLength + compressedSize, name });
    files.set(name, readEntryData(bytes, view, { name, localOffset, compressedSize, size, method, checksum, flags, refuse }));
  }
  return files;
}

interface EntryLocation {
  readonly name: string;
  readonly localOffset: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly method: number;
  readonly checksum: number;
  readonly flags: number;
  readonly refuse: (reason: string) => never;
}

function readEntryData(bytes: Uint8Array, view: DataView, entry: EntryLocation): Uint8Array {
  const { localOffset, compressedSize, size, method, checksum, refuse } = entry;
  if (localOffset + LOCAL_HEADER_SIZE > bytes.length || view.getUint32(localOffset, true) !== LOCAL_HEADER_SIGNATURE) {
    refuse("its data is not where the file list says");
  }
  const localNameLength = view.getUint16(localOffset + 26, true);
  const localExtraLength = view.getUint16(localOffset + 28, true);
  const localName = readName(bytes.subarray(localOffset + LOCAL_HEADER_SIZE, localOffset + LOCAL_HEADER_SIZE + localNameLength));
  if (localName !== entry.name) {
    refuse(`its data is stored under another name ("${localName}")`);
  }
  if (view.getUint16(localOffset + 8, true) !== method) {
    refuse("its data does not use the compression method of the file list");
  }
  if ((entry.flags & FLAG_DATA_DESCRIPTOR) === 0) {
    const localCompressedSize = view.getUint32(localOffset + 18, true);
    const localSize = view.getUint32(localOffset + 22, true);
    if (localCompressedSize !== compressedSize || localSize !== size) {
      refuse("its sizes differ between its data and the file list");
    }
  }
  const start = localOffset + LOCAL_HEADER_SIZE + localNameLength + localExtraLength;
  if (start + compressedSize > bytes.length) {
    refuse("its data goes past the end of the file");
  }
  const stored = bytes.subarray(start, start + compressedSize);
  let data: Uint8Array;
  if (method === METHOD_STORED) {
    data = new Uint8Array(stored);
  } else {
    try {
      // Never decompress past the declared size: a lying size cannot make the reader use more memory.
      data = new Uint8Array(inflateRawSync(stored, { maxOutputLength: Math.max(size, 1) }));
    } catch {
      return refuse("its compressed data is broken, or larger than declared");
    }
  }
  if (data.length !== size) {
    refuse(`it has ${data.length} bytes instead of the declared ${size}`);
  }
  if (crc32(data) !== checksum) {
    refuse("its CRC-32 is wrong (the file is damaged)");
  }
  return data;
}
