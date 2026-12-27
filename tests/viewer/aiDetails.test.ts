/**
 * The details of a mod, as the AI changes them.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { withDetailsChanged } from "../../editor/viewer/aiActions/changeDetails.ts";
import { presentInView } from "../../editor/viewer/aiActions/describe/modView.ts";
import { newGameLayer, newSublayer } from "../../editor/viewer/document/newMod.ts";

const SCENARIOS = [1, 2, 3];

test("a game layer is in the scenarios that are ticked, and always in the one it was opened from", () => {
  const layer = newGameLayer("RaceLevelStage", 3, null);
  const everywhere = withDetailsChanged(layer, { name: "Race", presentIn: [3, 1, 2] }, SCENARIOS);
  assert.equal(everywhere.info?.name, "Race");
  assert.deepEqual(presentInView(everywhere), { presentIn: [3, 1, 2] });
  assert.deepEqual(presentInView(withDetailsChanged(everywhere, { author: "Me" }, SCENARIOS)), { presentIn: [3, 1, 2] }, "not given: it stays");
  assert.deepEqual(presentInView(withDetailsChanged(everywhere, { presentIn: [3] }, SCENARIOS)), { presentIn: [3] });
  assert.throws(() => withDetailsChanged(layer, { presentIn: [1, 2] }, SCENARIOS), /opened from scenario 3/);
  for (const wrong of [[3, 4], ["3"], 3, null]) {
    assert.throws(() => withDetailsChanged(layer, { presentIn: wrong }, SCENARIOS), /presentIn must be a list of RaceLevelStage's scenarios: 1, 2, 3/);
  }
});

test("a sublayer has no scenarios of its own", () => {
  assert.deepEqual(presentInView(newSublayer()), {});
  assert.throws(() => withDetailsChanged(newSublayer(), { presentIn: [1] }, SCENARIOS), /only for a mod that changes a map of the game/);
});
