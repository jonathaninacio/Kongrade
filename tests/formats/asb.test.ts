/**
 * Reads the graph of the animations (core/formats/asb.ts). The graph of the test is small and made by hand: two
 * commands, a node for an animation of the bones, and a node with two entries that lead to two more nodes.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { readAsb } from "../../core/formats/asb.ts";

/**
 * "Wait" leads to the node 0, which plays it. "WaitTalk" leads to the node 1. Its entries lead to the node 2,
 * "WaitTalkStart", and to the node 3, "WaitTalk".
 */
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
  // The commands start at 0x6c. Each one has 0x30 bytes, with its name and its node.
  word(0x6c, names.Wait);
  word(0x6c + 0x2c, 0);
  word(0x9c, names.WaitTalk);
  word(0x9c + 0x2c, 1);
  // The nodes start at 0xcc. Each one has 0x24 bytes, with its type and its content.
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
  // Node 1 has the numbers that say that it has 2 entries, then where the entries are. An entry is a flag and a node.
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
