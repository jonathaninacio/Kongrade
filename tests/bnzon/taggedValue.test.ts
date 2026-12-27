/**
 * How the values of a BYML document are written in a patch. Each one comes back the same, and a number without its type
 * is refused.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeTaggedValue, encodeTaggedValue } from "../../core/bnzon/taggedValue.ts";
import { BymlTypeCode, type BymlValue } from "../../core/formats/byml/bymlTypes.ts";
import type { JsonValue } from "../../core/formats/json.ts";

function roundTrip(json: JsonValue): JsonValue {
  return encodeTaggedValue(decodeTaggedValue(json, "test"));
}

test("each kind of value comes back the same", () => {
  const samples: JsonValue[] = [
    "text",
    { $f32: -97.80000305175781 },
    { $f64: 0.1 },
    { $i32: -2147483648 },
    { $u32: 4294967295 },
    { $i64: "-9223372036854775808" },
    { $u64: "18446744073709551615" },
    { $bool: true },
    { $null: null },
    { $binary: "00ff10" },
    [{ $f32: 1 }, "a"],
    { Translate: { X: { $f32: 0 }, Y: { $f32: -342.79998779296875 }, Z: { $f32: 0 } }, $parent: "x" },
  ];
  for (const sample of samples) {
    assert.deepEqual(roundTrip(sample), sample, JSON.stringify(sample));
  }
});

test("a float written with many decimals is stored as the nearest 32-bit float", () => {
  const value = decodeTaggedValue({ $f32: -97.8 }, "test");
  assert.equal(typeof value === "object" && value.kind === "scalar" ? value.bytes.length : 0, 4);
  assert.deepEqual(encodeTaggedValue(value), { $f32: Math.fround(-97.8) });
});

test("a NaN float keeps its exact bytes", () => {
  const nan: BymlValue = { kind: "scalar", typeCode: BymlTypeCode.float32, bytes: new Uint8Array([1, 0, 0xc0, 0x7f]) };
  const json = encodeTaggedValue(nan);
  assert.deepEqual(json, { $raw: { type: BymlTypeCode.float32, hex: "0100c07f" } });
  assert.deepEqual(decodeTaggedValue(json, "test"), nan);
});

test("a hash whose only key looks like a tag is wrapped, and comes back as a hash", () => {
  const hash: BymlValue = { kind: "hash", entries: new Map([["$f32", "not a number"]]) };
  const json = encodeTaggedValue(hash);
  assert.deepEqual(json, { $hash: { $f32: "not a number" } });
  assert.deepEqual(decodeTaggedValue(json, "test"), hash);
});

test("a number without a type is refused, with an example of how to write it", () => {
  assert.throws(() => decodeTaggedValue({ Y: 12 }, "operations[0].value"), /operations\[0\]\.value\.Y: 12 has no type.*\$f32/);
});

test("a value that does not fit its type is refused", () => {
  assert.throws(() => decodeTaggedValue({ $i32: 2 ** 31 }, "here"), /\$i32/);
  assert.throws(() => decodeTaggedValue({ $u32: -1 }, "here"), /\$u32/);
  assert.throws(() => decodeTaggedValue({ $u64: "-1" }, "here"), /\$u64/);
  assert.throws(() => decodeTaggedValue({ $binary: "abc" }, "here"), /hexadecimal/);
});
