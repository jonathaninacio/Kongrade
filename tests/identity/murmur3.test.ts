/** MurmurHash3 gives the published values, and the name of a case in the save of the game. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { murmur3Text } from "../../core/identity/murmur3.ts";

test("murmur3 gives the published values", () => {
  assert.equal(murmur3Text(""), 0);
  assert.equal(murmur3Text("hello"), 0x248bfa47);
  assert.equal(murmur3Text("The quick brown fox jumps over the lazy dog"), 0x2e4ff723);
  assert.equal(murmur3Text("abc"), 0xb3dd93fa);
});

test("murmur3 of a banana's Guid is the name of its save case (La banane spectatrice, RaceLevelStage)", () => {
  assert.equal(murmur3Text("ae8e7479-5617-58dd-5cc8-063422e3d9de"), 0xac127ff4);
});
