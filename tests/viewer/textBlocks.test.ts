/** A long text cut in blocks (editor/viewer/textBlocks.ts): nothing lost, 50 lines each. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { LINES_PER_BLOCK, textBlocks } from "../../editor/viewer/textBlocks.ts";

test("a long text is cut in blocks of 50 lines, and nothing of it is lost", () => {
  const lines = Array.from({ length: 120 }, (_, index) => `line ${index}`);
  const blocks = textBlocks(lines.join("\n"));
  assert.deepEqual(blocks.map((block) => block.split("\n").length), [LINES_PER_BLOCK, LINES_PER_BLOCK, 20]);
  for (const text of ["", "one", "one\n", "\n\n", lines.join("\n"), `${lines.slice(0, 50).join("\n")}\n`, lines.slice(0, 100).join("\n")]) {
    assert.equal(textBlocks(text).join("\n"), text);
  }
});
