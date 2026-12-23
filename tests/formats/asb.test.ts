/**
 * The animation graph reader (core/formats/asb.ts), on a small graph made by hand: two commands, a skeletal animation
 * node, and a node whose two entries lead to two more.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readAsb } from "../../core/formats/asb.ts";

/** "Wait" → node 0 (plays "Wait"); "WaitTalk" → node 1, whose entries lead to node 2 ("WaitTalkStart") and node 3 ("WaitTalk"). */
function smallGraph(): Uint8Array {
  const bytes = new Uint8Array(0x1c0);
  const view = new DataView(bytes.buffer);
  const word = (at: number, value: number): void => view.setUint32(at, value >>> 0, true);
  bytes.set([..."ASB "].map((letter) => letter.charCodeAt(0)), 0);
  word(0x04, 0x419);
  word(0x0c, 2);
  word(0x10, 4);
  const pool = 0x1a0;
  word(0x24, pool);
  bytes.set(new TextEncoder().encode("Wait\0WaitTalk\0WaitTalkStart\0"), pool);
  const names = { Wait: 0, WaitTalk: 5, WaitTalkStart: 14 };
  // Commands at 0x6c, 0x30 bytes each: name, node.
  word(0x6c, names.Wait);
  word(0x6c + 0x2c, 0);
  word(0x9c, names.WaitTalk);
  word(0x9c + 0x2c, 1);
  // Nodes at 0xcc, 0x24 bytes each: type, body.
  const node = (index: number, type: number, body: number): void => {
    view.setUint16(0xcc + 0x24 * index, type, true);
    word(0xcc + 0x24 * index + 8, body);
  };
  node(0, 3, 0x160);
  node(1, 1, 0x170);
  node(2, 3, 0x190);
  node(3, 3, 0x198);
  word(0x164, names.Wait);
  word(0x194, names.WaitTalkStart);
  word(0x19c, names.WaitTalk);
  // Node 1: the count pair for 2 entries, their offsets, then each entry (a flag and the child).
  word(0x170, 2 | (2 << 24));
  word(0x174, (2 << 24) | (2 << 8));
  word(0x178, 0x180);
  word(0x17c, 0x188);
  word(0x184, 2);
  word(0x18c, 3);
  return bytes;
}

test("an animation graph's commands, and the animations each leads to", () => {
  const graph = readAsb(smallGraph());
  assert.deepEqual(graph.commands, ["Wait", "WaitTalk"]);
  assert.deepEqual(graph.animationsOf("Wait"), ["Wait"]);
  assert.deepEqual(graph.animationsOf("WaitTalk"), ["WaitTalkStart", "WaitTalk"]);
  assert.deepEqual(graph.animationsOf("Run"), []);
});

test("a file that is not an animation graph is refused", () => {
  assert.throws(() => readAsb(new Uint8Array(0x80)), /not an animation graph/);
});
