/** The teapot that shows the detail of the ground in the Parameters. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { teapotDistance, teapotMesh } from "../../editor/viewer/settings/teapot.ts";
import { previewReductionOf, TERRAIN_DETAILS } from "../../editor/viewer/settings/terrainDetail.ts";

test("finer steps never give bigger blocks; full keeps every cell", () => {
  const blocks = TERRAIN_DETAILS.map(previewReductionOf);
  for (let index = 1; index < blocks.length; index++) {
    assert.ok((blocks[index] ?? 0) <= (blocks[index - 1] ?? 0), `step ${TERRAIN_DETAILS[index]}`);
  }
  assert.equal(previewReductionOf("full"), 1);
  assert.ok(previewReductionOf("0.5") > 1);
});

test("the teapot: inside at its middle, outside far away; fewer triangles with bigger blocks", () => {
  assert.ok(teapotDistance(0, 0, 0) < 0);
  assert.ok(teapotDistance(5, 5, 5) > 0);
  const fine = teapotMesh(1).indices.length;
  const coarse = teapotMesh(4).indices.length;
  assert.ok(fine > 0 && coarse > 0 && coarse < fine / 4);
});
