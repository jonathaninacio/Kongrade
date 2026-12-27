/** Checks the sublayers of a map that is not open. The lagoon has three of them, and the rhinodrome has one. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { testsOnGame } from "../support/gameFiles.ts";

testsOnGame("the sublayers of a map, without opening it", ({ romfs }) => {
  const session = new ViewerSession(romfs, null);

  test("the lagoon has three sublayers, from the top down; the rhinodrome one", () => {
    const lake = session.library.sublayersOf("LakeLevelStage", 1);
    assert.deepEqual(
      lake.map((sublayer) => sublayer.index),
      [1, 2, 3],
    );
    assert.ok((lake[0]?.bottom ?? 0) > (lake[2]?.top ?? 0) - 1);
    assert.equal(session.library.sublayersOf("RaceLevelStage", 1).length, 1);
    assert.deepEqual(session.library.sublayersOf("LakeLevelStage", 999), []);
  });
});
