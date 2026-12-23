/**
 * Rules of the BYML reader and writer, checked without game files.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readByml } from "../../core/formats/byml/bymlReader.ts";
import { writeByml } from "../../core/formats/byml/bymlWriter.ts";
import { BymlTypeCode, type BymlHash, type BymlScalar, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import { isStrictlySorted, readBymlTables } from "../support/bymlTables.ts";

function float32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float32, bytes };
}

function float64(value: number): BymlScalar {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.float64, bytes };
}

function int32(value: number): BymlScalar {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setInt32(0, value, true);
  return { kind: "scalar", typeCode: BymlTypeCode.int32, bytes };
}

function hash(entries: [string, BymlValue][]): BymlHash {
  return { kind: "hash", entries: new Map(entries) };
}

/** A small document that uses every kind of value, including a repeated sub-tree and a NaN float. */
function sampleDocument(): BymlHash {
  const repeated = hash([["X", float32(1.5)], ["Y", float32(-2)], ["Z", float32(Number.NaN)]]);
  return hash([
    ["Name", "Test stage"],
    ["Count", int32(-7)],
    ["Big", float64(1234.5678)],
    ["BigAgain", float64(1234.5678)],
    ["Blob", { kind: "binary", data: new Uint8Array([9, 8, 7]) }],
    ["Positions", { kind: "array", items: [repeated, repeated, hash([["X", float32(3)]])] }],
    ["Labels", { kind: "array", items: ["é", "a", "Ω", ""] }],
    ["Nothing", { kind: "scalar", typeCode: BymlTypeCode.null, bytes: new Uint8Array(4) }],
  ]);
}

for (const endianness of ["little", "big"] as const) {
  for (const shareIdenticalNodes of [false, true]) {
    test(`a document reads back the same (${endianness}-endian, sharing ${shareIdenticalNodes ? "on" : "off"})`, () => {
      const original = sampleDocument();
      const document = readByml(writeByml(original, { endianness, shareIdenticalNodes }));
      assert.equal(document.endianness, endianness);
      assert.deepEqual(document.root, original);
    });
  }
}

test("sharing makes the file smaller and keeps the content", () => {
  const original = sampleDocument();
  const shared = writeByml(original, { shareIdenticalNodes: true });
  const unshared = writeByml(original, { shareIdenticalNodes: false });
  assert.ok(shared.length < unshared.length, `${shared.length} should be smaller than ${unshared.length}`);
  assert.deepEqual(readByml(shared).root, readByml(unshared).root);
});

test("keys are written sorted by UTF-8 bytes, so the game can search them", () => {
  const document = hash([["b", "x"], ["a", "y"], ["é", "z"], ["B", "w"]]);
  const bytes = writeByml(document);
  const view = new DataView(bytes.buffer);
  const keyTable = view.getUint32(4, true);
  const count = view.getUint32(keyTable, true) >>> 8;
  const keys: string[] = [];
  for (let index = 0; index < count; index++) {
    const start = keyTable + view.getUint32(keyTable + 4 + 4 * index, true);
    const end = bytes.indexOf(0, start);
    keys.push(new TextDecoder().decode(bytes.subarray(start, end)));
  }
  assert.deepEqual(keys, ["B", "a", "b", "é"]);
});

test("key and string tables are sorted even when one text starts like another", () => {
  // "a" must come before "ab", and "" before everything: a reversed length rule would put them the other way round.
  const document = hash([
    ["ab", "xy"],
    ["a", "x"],
    ["abc", ""],
    ["list", { kind: "array", items: ["xyz", "x", "xy"] }],
  ]);
  const tables = readBymlTables(writeByml(document));
  assert.deepEqual(tables.keys, ["a", "ab", "abc", "list"]);
  assert.deepEqual(tables.strings, ["", "x", "xy", "xyz"]);
  assert.ok(isStrictlySorted(tables.keys) && isStrictlySorted(tables.strings));
});

test("writing a document read from bytes gives the same bytes", () => {
  const bytes = writeByml(sampleDocument(), { shareIdenticalNodes: true });
  const document = readByml(bytes);
  assert.deepEqual(writeByml(document.root, { shareIdenticalNodes: true }), bytes);
});

test("a file that is not BYML is refused with a clear message", () => {
  assert.throws(() => readByml(new TextEncoder().encode("SARC and not BYML")), /not a BYML document/);
});
