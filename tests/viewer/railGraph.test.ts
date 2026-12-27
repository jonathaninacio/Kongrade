/** Checks the rails of the minecarts of the game: a ring, and rails that split and join. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { testsOnGame } from "../support/gameFiles.ts";

testsOnGame("minecart rails, read from the game", ({ romfs }) => {
  const session = new ViewerSession(romfs, null);

  test("the bonus stage's cart: a ring of 4 nodes, and 4 curves that each join two of them", () => {
    const cart = session.openMap("BonusMinecartAStage", 1, null).scene.objects.find((object) => object.className === "Minecart");
    const rail = cart?.rail;
    assert.ok(rail !== undefined && rail !== null);
    assert.equal(rail.nodes.length, 4);
    assert.equal(rail.edges.length, 4);
    assert.deepEqual(rail.junctions, []);
    assert.deepEqual(rail.edges.map(({ from }) => from).sort(), [0, 1, 2, 3]);
    assert.deepEqual(rail.edges.map(({ to }) => to).sort(), [0, 1, 2, 3]);
  });

  test("a Melt cart: its fork (two rails out) and its merge (two in) are junctions; its stations are read", () => {
    const carts = session.openMap("MeltLevelStage", 1, null).scene.objects.filter((object) => object.className === "Minecart");
    const withFork = carts.find((cart) => (cart.rail?.junctions.length ?? 0) >= 2);
    assert.ok(withFork?.rail !== undefined && withFork.rail !== null);
    assert.ok(withFork.rail.junctions.includes(29) && withFork.rail.junctions.includes(44));
    assert.ok(withFork.rail.stations.length >= 1);
  });
});
