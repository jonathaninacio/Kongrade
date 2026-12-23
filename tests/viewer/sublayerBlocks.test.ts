/**
 * A new sublayer's blocks put back from the catalogue (editor/viewer/modDocument.ts `withSublayerBlock`): the return
 * cannon and the World mood as many times as wanted, the floor boxes and the intro camera once only, all
 * pinned, and only in a sublayer (the World mood also in a game layer).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WORLD_RESET_KEY,
  FLOOR_BOX_KEYS,
  INTRO_CAMERA_KEY,
  RETURN_CAMERA_KEY,
  RETURN_CANNON_KEY,
  SUBLAYER_BLOCK_KEYS,
  newGameLayer,
  newSublayer,
  withSublayerBlock,
  type ModDocument,
} from "../../editor/viewer/modDocument.ts";

const AT: [number, number, number] = [12, -3, 7];

function placed(result: ModDocument | string): ModDocument {
  assert.notEqual(typeof result, "string", `refused: ${String(result)}`);
  return result as ModDocument;
}

/** The document without the blocks of `key`, as an older file may be (the editor itself never deletes a fixed one). */
function lacking(document: ModDocument, key: string): ModDocument {
  return { ...document, placements: document.placements.filter((placement) => placement.assetKey !== key) } as ModDocument;
}

test("the catalogue offers the blocks of a new sublayer, but its invisible wall and its death zone, always there", () => {
  const keys = new Set(newSublayer().placements.map((placement) => placement.assetKey).filter((key) => key !== FLOOR_BOX_KEYS.worldWall && key !== FLOOR_BOX_KEYS.deathZone));
  assert.deepEqual(new Set(SUBLAYER_BLOCK_KEYS), keys);
});

test("a missing floor box comes back once, pinned, where it is dropped, with a new sublayer's size", () => {
  const fresh = newSublayer();
  const size = fresh.placements.find((placement) => placement.assetKey === FLOOR_BOX_KEYS.mapBorder)?.scale;
  const without = lacking(fresh, FLOOR_BOX_KEYS.mapBorder);
  const back = placed(withSublayerBlock(without, FLOOR_BOX_KEYS.mapBorder, AT));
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
    const back = placed(withSublayerBlock(lacking(fresh, key), key, AT));
    assert.deepEqual(back.placements.find((placement) => placement.assetKey === key)?.position, AT);
  }
});

test("return cannons and environment blocks can be added again and again", () => {
  let document: ModDocument = newSublayer();
  document = placed(withSublayerBlock(document, RETURN_CANNON_KEY, AT));
  document = placed(withSublayerBlock(document, WORLD_RESET_KEY, AT));
  assert.equal(document.placements.filter((placement) => placement.assetKey === RETURN_CANNON_KEY).length, 2);
  assert.equal(document.placements.filter((placement) => placement.assetKey === WORLD_RESET_KEY).length, 2);
  assert.ok(document.placements.every((placement) => placement.pinned));
});

test("in a game layer only the World mood goes in", () => {
  const layer = newGameLayer("RaceLevelStage", 1, null);
  assert.equal(withSublayerBlock(layer, RETURN_CANNON_KEY, AT), "sublayerOnly");
  assert.equal(withSublayerBlock(layer, FLOOR_BOX_KEYS.landing, AT), "sublayerOnly");
  assert.equal(withSublayerBlock(layer, INTRO_CAMERA_KEY, AT), "sublayerOnly");
  assert.equal(placed(withSublayerBlock(layer, WORLD_RESET_KEY, AT)).placements.length, layer.placements.length + 1);
});
