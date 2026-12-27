/** The depth that the camera turns around, chosen when a zoom starts. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_ORBIT, MINIMUM_ORBIT, orbitDepth } from "../../editor/viewer/screen/orbitDepth.ts";

describe("the depth the camera turns around when a zoom starts", () => {
  it("is the depth of what is under the cursor", () => {
    assert.equal(orbitDepth(0.0001, 35, 11000), 35);
    assert.equal(orbitDepth(500, 12, null), 12);
  });

  it("comes back from far away: outside the scene, at least as far as its middle", () => {
    // A camera at 11 km from the map. The point that it turns around is 0.1 mm in front of it, or 20 m after a
    // visit in first person.
    assert.equal(orbitDepth(0.0001, null, 11237), 11237);
    assert.equal(orbitDepth(20, null, 11237), 11237);
    assert.equal(orbitDepth(800, null, 300), 800);
  });

  it("keeps a usable depth, and never lets the point stick to the camera", () => {
    assert.equal(orbitDepth(40, null, null), 40);
    assert.equal(orbitDepth(0.0001, null, null), DEFAULT_ORBIT);
    assert.equal(orbitDepth(Number.NaN, 0.2, null), DEFAULT_ORBIT);
    assert.equal(orbitDepth(0.5, null, -30), DEFAULT_ORBIT);
    for (const current of [0, 1e-9, 0.3, 2, 1e5]) {
      assert.ok(orbitDepth(current, null, null) >= MINIMUM_ORBIT);
    }
  });
});
