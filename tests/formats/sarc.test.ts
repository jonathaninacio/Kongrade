/** What the reader and the writer of SARC archives must do. No file of the game is needed. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { computeSarcNameHash, readSarc, writeSarc } from "../../core/formats/sarc.ts";

const encoder = new TextEncoder();

test("a written archive reads back with the same files", () => {
  const files = new Map<string, Uint8Array>([
    ["Map.byml", encoder.encode("map content")],
    ["Sub/Other.bin", new Uint8Array([0, 1, 2, 3, 255])],
    ["Empty.txt", new Uint8Array()],
  ]);
  const archive = readSarc(writeSarc(files));
  assert.equal(archive.files.size, files.size);
  for (const [name, data] of files) {
    assert.deepEqual(archive.files.get(name), data, `file ${name}`);
  }
});

test("writing what was read gives the same bytes", () => {
  const original = writeSarc(new Map([["A", encoder.encode("first")], ["B", encoder.encode("second")]]), 0x65, 0x80);
  const archive = readSarc(original);
  assert.deepEqual(writeSarc(archive.files, archive.hashMultiplier, 0x80), original);
});

test("file data starts on the requested alignment", () => {
  const alignment = 0x80;
  const bytes = writeSarc(new Map([["One", encoder.encode("x")], ["Two", encoder.encode("yy")]]), 0x65, alignment);
  const dataOffset = new DataView(bytes.buffer).getUint32(0x0c, true);
  assert.equal(dataOffset % alignment, 0);
});

test("the name hash treats bytes over 0x7F as negative, like the game", () => {
  // A name of one byte gives this byte. "é" has two bytes, 0xC3 and 0xA9, so it gives (0xC3 − 0x100) × 0x65 + (0xA9 −
  // 0x100).
  assert.equal(computeSarcNameHash("a", 0x65), 0x61);
  const expected = (((0xc3 - 0x100) * 0x65 + (0xa9 - 0x100)) >>> 0);
  assert.equal(computeSarcNameHash("é", 0x65), expected);
});

test("a file that is not a SARC archive is refused with a clear message", () => {
  assert.throws(() => readSarc(encoder.encode("NOTA SARC FILE AT ALL")), /not a SARC archive/);
});
