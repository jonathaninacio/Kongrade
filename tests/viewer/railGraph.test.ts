/**
 * A minecart's rails (editor/viewer/railGraph.ts), read from the game (skipped without it): the bonus stage's ring and a
 * Melt cart with a fork and a merge.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { railPoint } from "../../editor/viewer/railGraph.ts";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("minecart rails, read from the game", { skip: configured.skipReason }, () => {});
} else {
  const session = new ViewerSession(configured.romfs, null);

  test("the bonus stage's cart: a ring of 4 nodes and 4 curves that go through their nodes", () => {
    const cart = session.openScene("BonusMinecartAStage", 1, null).objects.find((object) => object.className === "Minecart");
    const rail = cart?.rail;
    assert.ok(rail !== undefined && rail !== null);
    assert.equal(rail.nodes.length, 4);
    assert.equal(rail.edges.length, 4);
    assert.deepEqual(rail.junctions, []);
    const edge = rail.edges[0];
    assert.ok(edge !== undefined);
    const start = railPoint(rail, edge, 0);
    const end = railPoint(rail, edge, 1);
    start.forEach((value, axis) => assert.ok(Math.abs(value - (rail.nodes[edge.from]?.[axis] ?? NaN)) < 1e-4));
    end.forEach((value, axis) => assert.ok(Math.abs(value - (rail.nodes[edge.to]?.[axis] ?? NaN)) < 1e-4));
  });

  test("a Melt cart: its fork (two rails out) and its merge (two in) are junctions; its stations are read", () => {
    const carts = session.openScene("MeltLevelStage", 1, null).objects.filter((object) => object.className === "Minecart");
    const withFork = carts.find((cart) => (cart.rail?.junctions.length ?? 0) >= 2);
    assert.ok(withFork?.rail !== undefined && withFork.rail !== null);
    assert.ok(withFork.rail.junctions.includes(29) && withFork.rail.junctions.includes(44));
    assert.ok(withFork.rail.stations.length >= 1);
  });
}
