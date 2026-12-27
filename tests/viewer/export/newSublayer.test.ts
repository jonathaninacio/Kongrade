/** What a new sublayer starts with: a return cannon, a World mood block and the boxes of its floor. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBnzon } from "../../../core/bnzon/parseBnzon.ts";
import { float32Of } from "../../../core/formats/byml/bymlNumbers.ts";
import { mapVector } from "../../../core/geometry/vector3.ts";
import { floorBoxOf } from "../../../editor/viewer/blocks/sublayer/floorBoxes.ts";
import { isReturnCannon } from "../../../editor/viewer/blocks/sublayer/sublayerParts.ts";
import { withModInfo } from "../../../editor/viewer/document/modInfo.ts";
import { newSublayer } from "../../../editor/viewer/document/newMod.ts";
import { withoutPlacements } from "../../../editor/viewer/document/removePlacements.ts";
import { modPatch } from "../../../editor/viewer/export/modPatch.ts";
import { isWorldResetBlock } from "../../../editor/viewer/mood/worldMood.ts";
import { assetOf, INFO, VERSIONS } from "../../support/exportedMods.ts";
import { asSublayer } from "../../support/modElements.ts";
import { present } from "../../support/present.ts";

test("a new sublayer has a return cannon (deletable): the patch asks the patcher for it, relative to the arrival", () => {
  const mod = asSublayer(withModInfo(newSublayer(), { ...INFO, sublayerNames: ["Cave", "Grotto", "Too many"] }));
  const cannon = mod.placements[0];
  assert.ok(cannon !== undefined && isReturnCannon(cannon) && cannon.pinned);
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  const made = patch.operations.find((operation) => operation.operation === "addReturnCannon");
  assert.ok(made?.operation === "addReturnCannon");
  const arrival = mod.arrival.position;
  assert.deepEqual(made.position, [cannon.position[0] - arrival[0], cannon.position[1] - arrival[1], cannon.position[2] - arrival[2]]);
  assert.equal(made.rotationY, 90);
  // There is one name for each sublayer, so 2 here. The other names are left out.
  assert.deepEqual(patch.sublayerNames, ["Cave", "Grotto"]);
  // When the cannon is deleted, the patch asks for none.
  const without = withoutPlacements(mod, [cannon.id]);
  assert.ok(!parseBnzon(modPatch(without, assetOf, VERSIONS).text).operations.some((operation) => operation.operation === "addReturnCannon"));
});

test("a new sublayer's World mood block is a copy of the game's YFogInvalidArea, at its centre, its ball around the box", () => {
  const mod = asSublayer(withModInfo(newSublayer(), INFO));
  const block = mod.placements.find(isWorldResetBlock);
  assert.ok(block !== undefined && block.pinned);
  const copy = parseBnzon(modPatch(mod, assetOf, VERSIONS).text).operations.find(
    (operation) => operation.operation === "copyObject" && operation.idSeed === `${block.id}/default-environment`,
  );
  assert.ok(copy?.operation === "copyObject");
  assert.deepEqual([copy.fromMap, copy.objectId, copy.toList], ["LakeLevelStage", "51333239-b0e7-4fc2-907f-4f5729b4e971", "AreaList"]);
  const arrival = mod.arrival.position;
  assert.deepEqual(copy.moveTo, [0 - arrival[0], 0 - arrival[1], 0 - arrival[2]]);
  // The zone of the game is a ball inside its box. All the corners of the box that is drawn are in this ball, which
  // goes a little above and under the box.
  const half = (axis: "X" | "Y" | "Z"): number =>
    present(float32Of(copy.set.find(({ field }) => field.join(".") === `Scale.${axis}`)?.value)) * 5;
  const [width, height, depth] = mapVector(block.scale, (scale) => scale * 5);
  const cornerInBall = (width / half("X")) ** 2 + (height / half("Y")) ** 2 + (depth / half("Z")) ** 2;
  assert.ok(cornerInBall <= 1.001, `a corner of the box is at ${cornerInBall} of the ball`);
  assert.equal(Math.round(half("Y")), Math.round(height * 1.2));
  // When the block is deleted, there is none.
  assert.ok(!modPatch(withoutPlacements(mod, [block.id]), assetOf, VERSIONS).text.includes("default-environment"));
});

test("a sublayer's floor boxes are declared in its header (relative to the arrival), for the patcher to make", () => {
  const mod = asSublayer(withModInfo(newSublayer(), INFO));
  const patch = parseBnzon(modPatch(mod, assetOf, VERSIONS).text);
  assert.ok(patch.floorBoxes !== null);
  const landing = present(mod.placements.find((placement) => floorBoxOf(placement) === "landing"));
  const arrival = mod.arrival.position;
  assert.deepEqual(patch.floorBoxes.landing, {
    position: [landing.position[0] - arrival[0], landing.position[1] - arrival[1], landing.position[2] - arrival[2]],
    scale: [6, 2, 6],
  });
  assert.ok(!patch.operations.some((operation) => operation.operation === "copyObject" && operation.idSeed.includes(landing.id)), "not a copy");
  const camera = present(mod.placements.find((placement) => placement.assetKey === "builtin:IntroCamera"));
  assert.deepEqual(
    patch.introCamera,
    [camera.position[0] - arrival[0], camera.position[1] - arrival[1], camera.position[2] - arrival[2]],
    "the intro camera: its place only",
  );
});
