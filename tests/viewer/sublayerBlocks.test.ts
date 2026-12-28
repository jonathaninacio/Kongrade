/** What a sublayer has from the start has no card in the catalogue, and what a mod has only once cannot come twice. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vector3 } from "../../core/geometry/vector3.ts";
import { RETURN_CANNON_KEY, RETURN_CANNON_NAME, TUNNEL_OUT_KEY, TUNNEL_OUT_NAME, WORLD_RESET_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import { isFixedPlacement } from "../../editor/viewer/blocks/sublayer/sublayerParts.ts";
import { BUILT_IN_CARDS, type BuiltInCard, offeredCards } from "../../editor/viewer/catalogue/blockCards.ts";
import { placedCard } from "../../editor/viewer/catalogue/placeCard.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newGameLayer, newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPastedPlacements } from "../../editor/viewer/document/pastePlacements.ts";
import { withoutPlacements } from "../../editor/viewer/document/removePlacements.ts";
import { accepted } from "../support/modElements.ts";

const AT: Vector3 = [12, -3, 7];
const CANNON: BuiltInCard = { builtIn: true, key: RETURN_CANNON_KEY, name: RETURN_CANNON_NAME };
const TUNNEL_OUT: BuiltInCard = { builtIn: true, key: TUNNEL_OUT_KEY, name: TUNNEL_OUT_NAME };

const offered = (document: ModDocument | null, isRiskyMode = true): string[] => offeredCards(BUILT_IN_CARDS, document, isRiskyMode).map(({ key }) => key);
const cannonsOf = ({ placements }: ModDocument): string[] => placements.filter(({ assetKey }) => assetKey === RETURN_CANNON_KEY).map(({ id }) => id);

test("the elements that a sublayer always has are in no card", () => {
  const keys = BUILT_IN_CARDS.map(({ key }) => key);
  const fixed = newSublayer().placements.filter(isFixedPlacement);
  assert.ok(fixed.length > 0);
  assert.deepEqual(fixed.filter(({ assetKey }) => keys.includes(assetKey)), []);
});

test("a sublayer has its tunnel OUT and its cannon, so the catalogue does not offer them", () => {
  assert.ok(!offered(newSublayer()).includes(TUNNEL_OUT_KEY));
  assert.ok(!offered(newSublayer()).includes(RETURN_CANNON_KEY));
  assert.ok(offered(newSublayer()).includes(WORLD_RESET_KEY));
});

test("the card of the cannon is back once the user deleted the cannon, and goes away when it is placed", () => {
  const fresh = newSublayer();
  const without = withoutPlacements(fresh, cannonsOf(fresh));
  assert.ok(offered(without).includes(RETURN_CANNON_KEY));
  const back = accepted(placedCard(without, CANNON, CANNON.name, AT));
  const cannon = back.placements.find(({ assetKey }) => assetKey === RETURN_CANNON_KEY);
  assert.deepEqual([cannon?.position, cannon?.pinned], [AT, true]);
  assert.ok(!offered(back).includes(RETURN_CANNON_KEY));
  assert.equal(placedCard(back, CANNON, CANNON.name, AT), "alreadyThere");
});

test("a change of a map of the game has no cannon, and gets one tunnel OUT, in the risky mode only", () => {
  const layer = newGameLayer("RaceLevelStage", 1, null);
  assert.ok(!offered(layer).includes(RETURN_CANNON_KEY));
  assert.equal(placedCard(layer, CANNON, CANNON.name, AT), "sublayerOnly");
  assert.ok(offered(layer).includes(TUNNEL_OUT_KEY));
  assert.ok(!offered(layer, false).includes(TUNNEL_OUT_KEY));
  const withTunnel = accepted(placedCard(layer, TUNNEL_OUT, TUNNEL_OUT.name, AT));
  assert.ok(offered(withTunnel).includes(TUNNEL_OUT_KEY), "its card stays, but it is refused");
  assert.equal(placedCard(withTunnel, TUNNEL_OUT, TUNNEL_OUT.name, AT), "exitThere");
});

test("without a mod, the catalogue has no cannon, and the tunnel OUT in the risky mode only", () => {
  assert.ok(!offered(null).includes(RETURN_CANNON_KEY));
  assert.ok(offered(null).includes(TUNNEL_OUT_KEY));
  assert.ok(!offered(null, false).includes(TUNNEL_OUT_KEY));
});

test("a pasted cannon only comes in a sublayer that has none", () => {
  const fresh = newSublayer();
  const copied = fresh.placements.filter(({ id }) => cannonsOf(fresh).includes(id));
  assert.equal(cannonsOf(withPastedPlacements(fresh, copied, AT).document).length, 1);
  const without = withoutPlacements(fresh, cannonsOf(fresh));
  assert.equal(cannonsOf(withPastedPlacements(without, copied, AT).document).length, 1);
});
