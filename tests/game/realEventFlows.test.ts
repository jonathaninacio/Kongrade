/**
 * Reads and writes all the dialogue files (EventFlow) of the game.
 *
 * A file is a dialogue, or a film of the game, which is refused with a clear message. A dialogue that is written again
 * stays the same, and its entry points have the same dictionary as in the game. Without the game, this test is skipped.
 */

import assert from "node:assert/strict";
import { readBfevfl } from "../../core/formats/eventFlow/readBfevfl.ts";
import { writeBfevfl } from "../../core/formats/eventFlow/writeBfevfl.ts";
import { checkPointers, entryPointDictionary } from "../support/eventFlowFiles.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("each EventFlow file of the game is a dialogue that stays the same once written, or a film that is refused", ({ romfs }) => {
  const paths = romfs.listPaths().filter((path) => path.startsWith("Event/EventFlow/") && path.endsWith(".bfevfl.zs"));
  let dialogueCount = 0;
  for (const path of paths) {
    const stored = romfs.readFile(path);
    let chart;
    try {
      chart = readBfevfl(stored);
    } catch (error: unknown) {
      assert.match(String(error), /cut scene/, path);
      continue;
    }
    const written = writeBfevfl(chart);
    assert.deepEqual(readBfevfl(written), chart, path);
    assert.deepEqual(entryPointDictionary(written), entryPointDictionary(stored), `${path}: the dictionary of the entry points`);
    checkPointers(written, path);
    dialogueCount += 1;
  }
  assert.ok(dialogueCount > 0, "the game has dialogues");
});
