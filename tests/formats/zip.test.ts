/**
 * The zip reader reads the packages of the project, and refuses each kind of trap.
 * `buildRawZip` writes the traps byte by byte, because the writer of the project refuses to write them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { findUnsafeNameReason } from "../../core/formats/zip/fileNames.ts";
import { readZip } from "../../core/formats/zip/readZip.ts";
import { writeZip } from "../../core/formats/zip/writeZip.ts";

const encoder = new TextEncoder();

interface RawEntry {
  readonly name: string;
  readonly data: Uint8Array;
  readonly deflate?: boolean;
  /** The lies of the headers, which make a broken or a dangerous file. */
  readonly declaredSize?: number;
  readonly flags?: number;
  readonly unixMode?: number;
  readonly wrongChecksum?: boolean;
}

/** Writes a zip file as it is described, and checks nothing. */
function buildRawZip(entries: readonly RawEntry[]): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const stored = entry.deflate === true ? deflateRawSync(entry.data) : Buffer.from(entry.data);
    const size = entry.declaredSize ?? entry.data.length;
    const checksum = entry.wrongChecksum === true ? (crc32(entry.data) ^ 1) >>> 0 : crc32(entry.data);
    const method = entry.deflate === true ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.flags ?? 0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(stored.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    parts.push(local, name, stored);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(entry.unixMode === undefined ? 20 : (3 << 8) | 20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(entry.flags ?? 0, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(stored.length, 20);
    header.writeUInt32LE(size, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(((entry.unixMode ?? 0) << 16) >>> 0, 38);
    header.writeUInt32LE(offset, 42);
    central.push(header, name);
    offset += 30 + name.length + stored.length;
  }
  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuffer, end]);
}

test("a written zip reads back with the same files", () => {
  const files = new Map([
    ["patch.bnzon", encoder.encode("{}")],
    ["assets/pieces/Tube.vgeob", new Uint8Array(5000).fill(7)],
    ["assets/empty.txt", new Uint8Array()],
  ]);
  assert.deepEqual(readZip(writeZip(files)), files);
});

test("an ordinary zip made by another tool (stored and deflated entries) is read", () => {
  const zip = buildRawZip([
    { name: "patch.bnzon", data: encoder.encode('{"a":1}') },
    { name: "assets/big.bin", data: new Uint8Array(10_000).fill(1), deflate: true },
  ]);
  assert.equal(readZip(zip).get("assets/big.bin")?.length, 10_000);
});

test("trapped zip files are refused, each with a clear reason", () => {
  const data = encoder.encode("x");
  const cases: [string, RawEntry[], RegExp][] = [
    ["parent folder", [{ name: "../../Windows/evil.dll", data }], /"\.\." part/],
    ["absolute path", [{ name: "/etc/passwd", data }], /absolute path/],
    ["drive letter", [{ name: "C:/evil.txt", data }], /not allowed/],
    ["backslash", [{ name: "assets\\..\\evil", data }], /not allowed/],
    ["Windows device", [{ name: "assets/con.txt", data }], /Windows reserves/],
    ["symbolic link", [{ name: "assets/link", data, unixMode: 0o120777 }], /symbolic link/],
    ["encrypted", [{ name: "assets/secret", data, flags: 1 }], /encrypted/],
    ["same name twice", [{ name: "a.txt", data }, { name: "A.TXT", data }], /same name/],
    ["damaged data", [{ name: "a.txt", data, wrongChecksum: true }], /CRC-32/],
    ["lying size", [{ name: "a.txt", data: new Uint8Array(100), deflate: true, declaredSize: 10 }], /broken|instead of/],
    ["zip bomb by a huge declared size", [{ name: "bomb.bin", data, declaredSize: 300 * 1024 * 1024 }], /at most/],
  ];
  for (const [label, entries, reason] of cases) {
    assert.throws(() => readZip(buildRawZip(entries)), reason, label);
  }
});

test("a zip bomb made of entries that share the same data is refused", () => {
  // One block of 10 MB of zeros, compressed. The list names it many times, and each name would take 10 MB more.
  const block = deflateRawSync(new Uint8Array(10 * 1024 * 1024));
  const name = Buffer.from("a.bin");
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc32(new Uint8Array(10 * 1024 * 1024)), 14);
  local.writeUInt32LE(block.length, 18);
  local.writeUInt32LE(10 * 1024 * 1024, 22);
  local.writeUInt16LE(name.length, 26);
  const central: Buffer[] = [];
  for (let copy = 0; copy < 3; copy++) {
    const copyName = Buffer.from(copy === 0 ? "a.bin" : `copy${copy}.bin`);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 10);
    header.writeUInt32LE(crc32(new Uint8Array(10 * 1024 * 1024)), 16);
    header.writeUInt32LE(block.length, 20);
    header.writeUInt32LE(10 * 1024 * 1024, 24);
    header.writeUInt16LE(copyName.length, 28);
    header.writeUInt32LE(0, 42); // every entry points to the same data
    central.push(header, copyName);
  }
  const centralBuffer = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(3, 8);
  end.writeUInt16LE(3, 10);
  end.writeUInt32LE(centralBuffer.length, 12);
  end.writeUInt32LE(30 + name.length + block.length, 16);
  const zip = Buffer.concat([local, name, block, centralBuffer, end]);
  assert.throws(() => readZip(zip), /overlaps the data of "a\.bin"/);
});

test("size and file count limits are applied", () => {
  const zip = buildRawZip([
    { name: "a.bin", data: new Uint8Array(2000) },
    { name: "b.bin", data: new Uint8Array(2000) },
  ]);
  const limits = { maximumFileSize: 1000, maximumTotalSize: 3000, maximumFileCount: 10 };
  assert.throws(() => readZip(zip, limits), /at most 1000/);
  assert.throws(() => readZip(zip, { ...limits, maximumFileSize: 5000 }), /in total/);
  assert.throws(() => readZip(zip, { ...limits, maximumFileSize: 5000, maximumTotalSize: 9000, maximumFileCount: 1 }), /at most 1 are accepted/);
});

test("a file that is not a zip is refused", () => {
  assert.throws(() => readZip(encoder.encode("this is not a zip file at all, just text")), /not a zip file/);
});

test("our writer refuses unsafe names too", () => {
  assert.throws(() => writeZip(new Map([["../x", new Uint8Array()]])), /Cannot write/);
  assert.equal(findUnsafeNameReason("assets/pieces/Tube_0.vgeob"), null);
});
