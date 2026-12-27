/** An open exit with ground in its ring. */

import assert from "node:assert/strict";
import { GROUND_UNDER_THE_EXIT, installedStoppers } from "../support/exitStoppers.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("an open exit with ground in its ring has no stopper: the peg digs through the ground", ({ romfs }) => {
  const stoppers = installedStoppers(romfs, GROUND_UNDER_THE_EXIT, { floorBelow: true });
  assert.deepEqual(stoppers, []);
});
