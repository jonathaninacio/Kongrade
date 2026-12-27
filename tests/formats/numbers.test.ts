/** The numbers of the data keep three decimals. The user reads two. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { dataNumber, shownNumber, shownNumbers } from "../../core/formats/numbers.ts";
import { newGameLayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withRoundedNumbers } from "../../editor/viewer/document/roundedNumbers.ts";

test("the data keeps 3 decimals, the user reads 2; no -0, no float noise", () => {
  assert.equal(dataNumber(-3.5999999999999996), -3.6);
  assert.equal(dataNumber(80.39999999999999), 80.4);
  assert.equal(dataNumber(1.23456), 1.235);
  assert.equal(Object.is(dataNumber(-0.0001), 0), true);
  assert.equal(shownNumber(1.23456), "1.23");
  assert.equal(shownNumber(15.6), "15.6");
  assert.equal(shownNumbers([-3.5999999999999996, 15.6, 80.39999999999999]), "-3.6, 15.6, 80.4");
});

test("a document's places, turns and stretches are kept to 3 decimals; a rounded document stays the same object", () => {
  const document = withPlacement(newGameLayer("LakeLevelStage", 1, null), {
    assetKey: "a",
    label: "A",
    position: [1.00049, 2.123456, -3.5999999999999996],
    rotation: [0, 45.00001, 0],
    scale: [1, 1, 1],
  });
  const rounded = withRoundedNumbers(document);
  assert.deepEqual(rounded.placements[0]?.position, [1, 2.123, -3.6]);
  assert.deepEqual(rounded.placements[0]?.rotation, [0, 45, 0]);
  assert.equal(withRoundedNumbers(rounded), rounded);
});
