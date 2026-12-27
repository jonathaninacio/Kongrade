/** Reads the program of the game, and finds what its characters do while they wait. The bytes are made by hand. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { decompressLz4Block } from "../../core/formats/lz4.ts";
import { nsoDataSegment } from "../../core/formats/nsoProgram.ts";
import { findWaitLists, waitListFor } from "../../core/game/npcWaitLists.ts";

// "abc", then 9 bytes copied from 3 bytes before. It gives "abcabcabcabc".
const BLOCK = new Uint8Array([0x35, 0x61, 0x62, 0x63, 0x03, 0x00]);

test("an LZ4 block is read, its copies overlapping what they write", () => {
  assert.equal(new TextDecoder().decode(decompressLz4Block(BLOCK, 12)), "abcabcabcabc");
  assert.throws(() => decompressLz4Block(BLOCK, 13), /gives 12 bytes, not 13/);
  assert.throws(() => decompressLz4Block(new Uint8Array([0x10, 0x61, 0x05, 0x00]), 6), /copy goes outside/);
});

function nso(compressed: boolean): Uint8Array {
  const stored = compressed ? BLOCK : new TextEncoder().encode("abcabcabcabc");
  const bytes = new Uint8Array(0x100 + stored.length);
  const view = new DataView(bytes.buffer);
  bytes.set([..."NSO0"].map((letter) => letter.charCodeAt(0)), 0);
  view.setUint32(0x0c, compressed ? 1 << 2 : 0, true);
  view.setUint32(0x30, 0x100, true);
  view.setUint32(0x38, 12, true);
  view.setUint32(0x68, stored.length, true);
  bytes.set(stored, 0x100);
  return bytes;
}

test("an NSO file's data segment, compressed or not", () => {
  assert.equal(new TextDecoder().decode(nsoDataSegment(nso(true))), "abcabcabcabc");
  assert.equal(new TextDecoder().decode(nsoDataSegment(nso(false))), "abcabcabcabc");
  assert.throws(() => nsoDataSegment(new Uint8Array(0x100)), /not an NSO/);
});

test("the lists of waits in a program's data: runs of names starting with Wait, the first one Wait", () => {
  const data = new TextEncoder().encode(
    "xx\0Wait\0\0\0\0WaitDig\0WaitTalk\0\0\0\0Other\0" + "Waiting\0WaitA\0WaitB\0\0\0X\0" + "Wait\0\0\0\0WaitA\0\0\0",
  );
  assert.deepEqual(findWaitLists(data), [["Wait", "WaitDig", "WaitTalk"]]);
});

test("an NPC's list: the longest whose names are all its commands, none when two different ones tie", () => {
  const miner = ["Wait", "WaitDig", "WaitTalk", "WaitSitting"];
  const short = ["Wait", "WaitDig", "WaitTalk"];
  const other = ["Wait", "WaitSwim", "WaitTalk"];
  const commands = ["Run", "Wait", "WaitDig", "WaitSitting", "WaitTalk"];
  assert.deepEqual(waitListFor([short, miner, other], commands), miner);
  assert.equal(waitListFor([other], commands), null);
  assert.equal(waitListFor([short, ["Wait", "WaitTalk", "WaitDig"]], commands), null);
  assert.deepEqual(waitListFor([short, [...short]], commands), short);
});
