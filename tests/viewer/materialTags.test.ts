/** The few words that a card shows about a material. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { materialTags } from "../../editor/viewer/materials/materialTags.ts";

test("snow: DK eats it, it is cold, it sticks, and it breaks easily", () => {
  const tags = materialTags({ edible: true, behaviour: { HardnessType: "HardnessLv1", HeatType: "Cold", StickType: "Stick" } });
  assert.deepEqual(tags.map(({ name }) => name), ["edible", "cold", "sticky", "breaksEasily"]);
  assert.equal(tags[0]?.tone, "good");
});

test("what hurts DK is told as a danger", () => {
  const tags = materialTags({ edible: false, behaviour: { HeatType: "Heat", NeedleType: "Death", ElectroType: "Generator", HardnessType: "Unbreakable" } });
  assert.deepEqual(tags.filter(({ tone }) => tone === "bad").map(({ name }) => name), ["burns", "deadly", "shocks"]);
});

test("a material that says no hardness breaks with hits, and what a setting does not say gives no tag", () => {
  assert.deepEqual(materialTags({ edible: false, behaviour: { HeatType: "Normal", FloorSlipType: "NoSlip" } }), [{ name: "breaksWithHits", tone: "plain" }]);
});
