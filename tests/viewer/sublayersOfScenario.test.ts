/**
 * The sublayers of a map read without opening it (ViewerSession.sublayersOfScenario): the lagoon has three floors,
 * the rhinodrome one.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the sublayers of a map, without opening it", { skip: configured.skipReason }, () => {});
} else {
  const session = new ViewerSession(configured.romfs, null);

  test("the lagoon has three sublayers, from the top down; the rhinodrome one", () => {
    const lake = session.sublayersOfScenario("LakeLevelStage", 1);
    assert.deepEqual(
      lake.map((sublayer) => sublayer.index),
      [1, 2, 3],
    );
    assert.ok((lake[0]?.bottom ?? 0) > (lake[2]?.top ?? 0) - 1);
    assert.equal(session.sublayersOfScenario("RaceLevelStage", 1).length, 1);
    assert.deepEqual(session.sublayersOfScenario("LakeLevelStage", 999), []);
  });
}
