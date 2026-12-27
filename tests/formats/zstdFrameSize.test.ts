/**
 * Checks the size that a compressed file says it has once it is decompressed.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { compressZstd } from "../../core/formats/zstd.ts";
import { zstdFrameContentSize } from "../../core/formats/zstdFrameSize.ts";

test("the header of a compressed file says the size of its content", () => {
  for (const size of [0, 1, 255, 256, 300, 70_000]) {
    assert.equal(zstdFrameContentSize(compressZstd(new Uint8Array(size).fill(7))), size);
  }
  assert.equal(zstdFrameContentSize(new TextEncoder().encode("not a compressed file")), null);
});
