/** The blocks that a sublayer has at first can be put back from the catalogue. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import {
  FLOOR_BOX_KEYS,
  INTRO_CAMERA_KEY,
  RETURN_CAMERA_KEY,
  RETURN_CANNON_KEY,
  SUBLAYER_BLOCK_KEYS,
  WORLD_RESET_KEY,
} from "../../editor/viewer/blocks/blockKeys.ts";
import { withSublayerBlock } from "../../editor/viewer/blocks/sublayer/sublayerParts.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer, newSublayer } from "../../editor/viewer/document/newMod.ts";
import { accepted } from "../support/modElements.ts";

const AT: Vector3 = [12, -3, 7];

/**
 * The document without the blocks of `key`, as in an older file. The editor itself never deletes a block that must be
 * there.
 */
function lacking(document: ModDocument, key: string): ModDocument {
  return { ...document, placements: document.placements.filter((placement) => placement.assetKey !== key) };
}

test("the catalogue offers the blocks of a new sublayer, but its invisible wall and its death zone, always there", () => {
  const keys = new Set(newSublayer().placements.map((placement) => placement.assetKey).filter((key) =>
    key !== FLOOR_BOX_KEYS.worldWall && key !== FLOOR_BOX_KEYS.deathZone));
  assert.deepEqual(new Set(SUBLAYER_BLOCK_KEYS), keys);
});

test("a missing floor box comes back once, pinned, where it is dropped, with a new sublayer's size", () => {
  const fresh = newSublayer();
  const size = fresh.placements.find((placement) => placement.assetKey === FLOOR_BOX_KEYS.mapBorder)?.scale;
  const without = lacking(fresh, FLOOR_BOX_KEYS.mapBorder);
  const back = accepted(withSublayerBlock(without, FLOOR_BOX_KEYS.mapBorder, AT));
  const border = back.placements.filter((placement) => placement.assetKey === FLOOR_BOX_KEYS.mapBorder);
  assert.equal(border.length, 1);
  assert.deepEqual(border[0]?.position, AT);
  assert.deepEqual(border[0]?.scale, size);
  assert.equal(border[0]?.pinned, true);
  assert.equal(withSublayerBlock(back, FLOOR_BOX_KEYS.mapBorder, AT), "alreadyThere");
});

test("a second intro or return camera is refused; a missing one comes back", () => {
  const fresh = newSublayer();
  for (const key of [INTRO_CAMERA_KEY, RETURN_CAMERA_KEY]) {
    assert.equal(withSublayerBlock(fresh, key, AT), "alreadyThere");
    const back = accepted(withSublayerBlock(lacking(fresh, key), key, AT));
    assert.deepEqual(back.placements.find((placement) => placement.assetKey === key)?.position, AT);
  }
});

test("return cannons and environment blocks can be added again and again", () => {
  let document: ModDocument = newSublayer();
  document = accepted(withSublayerBlock(document, RETURN_CANNON_KEY, AT));
  document = accepted(withSublayerBlock(document, WORLD_RESET_KEY, AT));
  assert.equal(document.placements.filter((placement) => placement.assetKey === RETURN_CANNON_KEY).length, 2);
  assert.equal(document.placements.filter((placement) => placement.assetKey === WORLD_RESET_KEY).length, 2);
  assert.ok(document.placements.every((placement) => placement.pinned));
});

test("in a game layer only the World mood goes in", () => {
  const layer = newGameLayer("RaceLevelStage", 1, null);
  assert.equal(withSublayerBlock(layer, RETURN_CANNON_KEY, AT), "sublayerOnly");
  assert.equal(withSublayerBlock(layer, FLOOR_BOX_KEYS.landing, AT), "sublayerOnly");
  assert.equal(withSublayerBlock(layer, INTRO_CAMERA_KEY, AT), "sublayerOnly");
  assert.equal(accepted(withSublayerBlock(layer, WORLD_RESET_KEY, AT)).placements.length, layer.placements.length + 1);
});
