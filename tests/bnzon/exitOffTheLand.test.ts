/** An open exit with no ground in its ring. */

import assert from "node:assert/strict";
import { GROUND_AWAY_FROM_THE_EXIT, installedStoppers } from "../support/exitStoppers.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("an open exit with no ground in its ring is closed with a stopper, for its peg to dig through", ({ romfs }) => {
  const stoppers = installedStoppers(romfs, GROUND_AWAY_FROM_THE_EXIT, { floorBelow: true });
  assert.equal(stoppers.length, 1);
});
