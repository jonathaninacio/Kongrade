/** The exit of the last floor. */

import assert from "node:assert/strict";
import { GROUND_AWAY_FROM_THE_EXIT, installedStoppers } from "../support/exitStoppers.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("the exit of the last floor has no stopper: it is plugged", ({ romfs }) => {
  const stoppers = installedStoppers(romfs, GROUND_AWAY_FROM_THE_EXIT, { floorBelow: false });
  assert.deepEqual(stoppers, []);
});
