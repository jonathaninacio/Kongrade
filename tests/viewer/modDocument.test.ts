/** The mod in Create: a new sublayer, its elements, its tunnels and its details. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RECYCLE_VOXEL_KEY } from "../../editor/viewer/blocks/blockKeys.ts";
import {
  isRecyclePair,
  newRecyclePair,
  RECYCLE_DEFAULT_SIZE,
  RECYCLE_SIZE_LIMITS,
  recycleBox,
  withRecycleBoxChanged,
} from "../../editor/viewer/blocks/recycleVoxel.ts";
import { floorBoxOf } from "../../editor/viewer/blocks/sublayer/floorBoxes.ts";
import { newTunnelPlacement, placementTunnel, TUNNEL_RADIUS, tunnelOfPlacement, withTunnelMoved } from "../../editor/viewer/blocks/sublayer/tunnels.ts";
import { sessionText } from "../../editor/viewer/document/editorSession.ts";
import { isRiskyDocument } from "../../editor/viewer/document/gameLayer.ts";
import { EMPTY_MOD_INFO, isModInfoValid, withModInfo } from "../../editor/viewer/document/modInfo.ts";
import { withPlacementTransformed } from "../../editor/viewer/document/movePlacements.ts";
import { newGameLayer, newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { withPlacementPinned } from "../../editor/viewer/document/placementSettings.ts";
import { readModDocument } from "../../editor/viewer/document/read/readModDocument.ts";
import { readSession } from "../../editor/viewer/document/read/readSession.ts";
import { withoutPlacements } from "../../editor/viewer/document/removePlacements.ts";
import { asSaved } from "../support/asSaved.ts";
import { withItsFloorBoxes } from "../support/exportedMods.ts";
import { withJsonAt } from "../support/jsonQuery.ts";
import { present } from "../support/present.ts";

/**
 * A new sublayer without its cannon, its mood block and its boxes. The only copies are then the ones that the test
 * adds.
 */
const bareSublayer = (): ReturnType<typeof newSublayer> => ({ ...newSublayer(), placements: [] });

/** A sublayer, as it is after a read: with its boxes, its intro camera and its return camera. */
describe("mod documents", () => {
  it("makes a new sublayer with an arrival tunnel above and an exit tunnel below, of the standard radius, and a return cannon", () => {
    const sublayer = newSublayer();
    assert.equal(sublayer.kind, "sublayer");
    assert.equal(sublayer.arrival.radius, TUNNEL_RADIUS);
    assert.equal(sublayer.exit.radius, 15);
    assert.ok(sublayer.arrival.position[1] > sublayer.exit.position[1]);
    assert.ok(sublayer.arrival.position[0] > sublayer.exit.position[0]);
    // Both tunnels have the same direction, from the arrival to the exit. It is a quarter turn from +Z, with the
    // clock.
    assert.equal(sublayer.arrival.direction, 270);
    assert.equal(sublayer.exit.direction, 270);
    // The cannon that goes back up, and a block that takes away the height fog. They are at the top of the list.
    // They are copies, so they can be deleted.
    assert.deepEqual(
      sublayer.placements.map((placement) => [placement.assetKey, placement.pinned]),
      [
        ["builtin:ReturnCannon", true],
        ["builtin:WorldReset", true],
        ["builtin:FloorArea", true],
        ["builtin:MapBorder", true],
        ["builtin:Landing", true],
        ["builtin:IntroCamera", true],
        ["builtin:ReturnCamera", true],
        ["builtin:InvisibleWall", true],
        ["builtin:SublayerDeathZone", true],
      ],
    );
  });

  it("keeps a sublayer's five floor boxes: never deleted, added to a sublayer saved before them, under its arrival for the landing", () => {
    const sublayer = newSublayer();
    const boxes = sublayer.placements.filter((placement) => floorBoxOf(placement) !== null);
    assert.deepEqual(boxes.map(floorBoxOf), ["floorArea", "mapBorder", "landing", "worldWall", "deathZone"]);
    const kept = withoutPlacements(sublayer, sublayer.placements.map((placement) => placement.id));
    assert.deepEqual(
      kept.placements.map((placement) => floorBoxOf(placement) ?? placement.assetKey),
      ["floorArea", "mapBorder", "landing", "builtin:IntroCamera", "builtin:ReturnCamera", "worldWall", "deathZone"],
      "only the deletable ones go",
    );
    const landing = present(boxes[2]);
    assert.deepEqual(landing.position, [sublayer.arrival.position[0], sublayer.exit.position[1], sublayer.arrival.position[2]]);
    const saved = asSaved({ ...sublayer, placements: [] });
    assert.deepEqual(
      readModDocument(saved, "d").placements.map((placement) => floorBoxOf(placement) ?? placement.assetKey),
      ["floorArea", "mapBorder", "landing", "builtin:IntroCamera", "builtin:ReturnCamera", "worldWall", "deathZone"],
    );
  });

  it("groups a new sublayer's environment block, floor area, map border, wall and death zone; puts its intro camera 34.2 m above its landing", () => {
    const sublayer = newSublayer();
    const grouped = sublayer.placements.filter((placement) => placement.group !== undefined).map((placement) => placement.assetKey);
    assert.deepEqual(grouped, ["builtin:WorldReset", "builtin:FloorArea", "builtin:MapBorder", "builtin:InvisibleWall", "builtin:SublayerDeathZone"]);
    const landing = present(sublayer.placements.find((placement) => floorBoxOf(placement) === "landing"));
    const camera = present(sublayer.placements.find((placement) => placement.assetKey === "builtin:IntroCamera"));
    assert.deepEqual(camera.position, [landing.position[0], landing.position[1] + 34.2, landing.position[2]]);
  });

  it("gives each new element the next id", () => {
    let document = withPlacement(bareSublayer(), { assetKey: "k1", label: "Rock", position: [1, 2, 3], rotation: [0, 90, 0], scale: [1, 1, 1] });
    document = withPlacement(document, { assetKey: "k2", label: "Box", position: [4, 5, 6], rotation: [0, 0, 0], scale: [2, 2, 2] });
    assert.deepEqual(
      document.placements.map((placement) => placement.id),
      ["p1", "p2"],
    );
  });

  it("deletes one copy by its id, the others keeping theirs; a new copy takes a free id", () => {
    let document = withPlacement(bareSublayer(), { assetKey: "k1", label: "Rock", position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] });
    document = withPlacement(document, { assetKey: "k2", label: "Box", position: [4, 5, 6], rotation: [0, 0, 0], scale: [1, 1, 1] });
    document = withPlacement(document, { assetKey: "k3", label: "Rain", position: [7, 8, 9], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const without = withoutPlacements(document, ["p1"]);
    assert.deepEqual(without.placements.map((placement) => placement.id), ["p2", "p3"]);
    assert.deepEqual(without.placements[0], document.placements[1]);
    assert.deepEqual(withoutPlacements(document, ["p9"]), document);
    // Delete works on several copies selected with Shift. One that the mod does not have changes nothing.
    assert.deepEqual(withoutPlacements(document, ["p3", "p1", "p9"]).placements.map((placement) => placement.id), ["p2"]);
    const again = withPlacement(without, { assetKey: "k4", label: "Tree", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
    assert.equal(new Set(again.placements.map((placement) => placement.id)).size, 3);
  });

  it("moves, turns and stretches one copy, the others staying as they are", () => {
    let document = withPlacement(bareSublayer(), { assetKey: "k1", label: "Rock", position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] });
    document = withPlacement(document, { assetKey: "k2", label: "Box", position: [4, 5, 6], rotation: [0, 0, 0], scale: [1, 1, 1] });
    const moved = withPlacementTransformed(withPlacementTransformed(document, "p2", { position: [7, 8, 9] }), "p2", { rotation: [0, 45, 0], scale: [2, 1, 1] });
    assert.deepEqual(moved.placements[0], document.placements[0]);
    assert.deepEqual(moved.placements[1], {
      id: "p2",
      assetKey: "k2",
      label: "Box",
      position: [7, 8, 9],
      rotation: [0, 45, 0],
      scale: [2, 1, 1],
      pinned: false,
    });
    assert.deepEqual(withPlacementTransformed(document, "p9", { position: [0, 0, 0] }), document);
  });

  it("pins a copy and unpins it; a new copy is not pinned", () => {
    const document = withPlacement(bareSublayer(), { assetKey: "k1", label: "Rock", position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1] });
    assert.equal(document.placements[0]?.pinned, false);
    const pinned = withPlacementPinned(document, "p1", true);
    assert.equal(pinned.placements[0]?.pinned, true);
    assert.equal(withPlacementPinned(pinned, "p1", false).placements[0]?.pinned, false);
    assert.deepEqual(
      readSession(sessionText({ view: { map: null, camera: null }, create: { document: pinned, camera: null } })).create.document,
      withItsFloorBoxes(pinned),
    );
  });

  it("moves a tunnel and turns it around the vertical, the other tunnel staying", () => {
    const document = bareSublayer();
    const moved = withTunnelMoved(withTunnelMoved(document, "exit", { position: [5, -50, 5] }), "exit", { direction: 90 });
    assert.ok(moved.kind === "sublayer");
    assert.deepEqual(moved.exit, { ...document.exit, position: [5, -50, 5], direction: 90 });
    assert.deepEqual(moved.arrival, document.arrival);
  });

  it("places a tunnel IN or OUT as a copy of the standard radius, its direction its Rotate Y", () => {
    const layer = withPlacement(newGameLayer("RaceLevelStage", 3, null), newTunnelPlacement("exit", [1, 2, 3]));
    const placed = layer.placements[0];
    assert.ok(placed !== undefined);
    assert.equal(tunnelOfPlacement(placed), "exit");
    assert.equal(tunnelOfPlacement(newTunnelPlacement("arrival", [0, 0, 0])), "arrival");
    assert.equal(tunnelOfPlacement({ assetKey: "k1" }), null);
    assert.deepEqual(placementTunnel(placed), { position: [1, 2, 3], radius: TUNNEL_RADIUS, direction: 270 });
    assert.deepEqual(readSession(sessionText({ view: { map: null, camera: null }, create: { document: layer, camera: null } })).create.document, layer);
  });

  it("opens a stratum of a game map in Create (risky), saved and read back; it has no tunnels", () => {
    const layer = withPlacement(newGameLayer("RaceLevelStage", 3, 1), {
      assetKey: "k1",
      label: "Rock",
      position: [1, 2, 3],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    assert.ok(isRiskyDocument(layer));
    assert.ok(!isRiskyDocument(bareSublayer()));
    assert.deepEqual(withTunnelMoved(layer, "exit", { direction: 90 }), layer);
    assert.deepEqual(readSession(sessionText({ view: { map: null, camera: null }, create: { document: layer, camera: null } })).create.document, layer);
    assert.throws(() => readModDocument(asSaved({ ...layer, stage: "../x" }), "d"), /d\.stage/);
  });

  it("keeps the mod's details (moved from View to Create): saved and read back, empty texts absent, faulty ones refused", () => {
    assert.equal(bareSublayer().info, undefined);
    const document = withModInfo(newGameLayer("RaceLevelStage", 3, 1), {
      ...EMPTY_MOD_INFO,
      name: "Island",
      author: "me",
      version: " ",
      website: "https://example.test",
    });
    assert.deepEqual(document.info, {
      name: "Island",
      layerCount: 1,
      sublayerNames: [],
      author: "me",
      version: null,
      description: null,
      contact: null,
      website: "https://example.test",
      releaseNotes: null,
    });
    assert.deepEqual(readSession(sessionText({ view: { map: null, camera: null }, create: { document, camera: null } })).create.document, document);
    assert.ok(isModInfoValid(present(document.info)));
    assert.ok(!isModInfoValid(EMPTY_MOD_INFO));
    assert.throws(() => readModDocument(asSaved({ ...document, info: { ...document.info, layerCount: 0 } }), "d"), /d\.info\.layerCount/);
    assert.throws(() => readModDocument(asSaved({ ...document, info: { ...document.info, name: 5 } }), "d"), /d\.info\.name/);
    // The names of the sublayers are kept. A document of before has none.
    const named = withModInfo(document, { ...present(document.info), layerCount: 2, sublayerNames: ["Cave", "Grotto"] });
    assert.deepEqual(readModDocument(asSaved(named), "d").info?.sublayerNames, ["Cave", "Grotto"]);
    const { sublayerNames: _names, ...before } = present(document.info);
    assert.deepEqual(readModDocument(asSaved({ ...document, info: before }), "d").info?.sublayerNames, []);
    assert.throws(() => readModDocument(asSaved({ ...document, info: { ...document.info, sublayerNames: [5] } }), "d"), /d\.info\.sublayerNames/);
  });

  it("reads a copy saved before copies could turn or stretch as unturned and unstretched", () => {
    const old = { ...bareSublayer(), placements: [{ id: "p1", assetKey: "k1", label: "Rock", position: [1, 2, 3] }] };
    const read = readModDocument(asSaved(old), "document");
    assert.deepEqual(read.placements[0]?.rotation, [0, 0, 0]);
    assert.deepEqual(read.placements[0]?.scale, [1, 1, 1]);
  });

  it("places a RecycleVoxel pair: box A's base on the point, box B beside it, both of the default size", () => {
    const document = withPlacement(bareSublayer(), newRecyclePair([10, 20, 30]));
    const pair = document.placements[0];
    assert.ok(pair !== undefined && isRecyclePair(pair));
    assert.equal(pair.assetKey, RECYCLE_VOXEL_KEY);
    // The position of A is the middle of its base, as "Translate" in the game. So it is on the point.
    assert.deepEqual(recycleBox(pair, "source"), { position: [10, 20, 30], rotation: [0, 0, 0], scale: RECYCLE_DEFAULT_SIZE });
    const target = recycleBox(pair, "target");
    assert.ok(target.position[0] > 10 + RECYCLE_DEFAULT_SIZE[0], "B stands clear of A");
    assert.deepEqual(target.scale, RECYCLE_DEFAULT_SIZE);
    // A copy of an asset from the game is not a pair.
    assert.equal(
      isRecyclePair(
        present(withPlacement(bareSublayer(), {
          assetKey: "k",
          label: "Rock",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        }).placements[0]),
      ),
      false,
    );
  });

  it("moves and turns one box of a pair at a time, but both share one size, kept above the smallest", () => {
    const document = withPlacement(bareSublayer(), newRecyclePair([0, 0, 0]));
    const id = document.placements[0]?.id ?? "";
    const moved = withRecycleBoxChanged(document, id, "target", { position: [1, 2, 3], scale: [8, -0.1, 4] });
    const pair = present(moved.placements[0]);
    assert.deepEqual(recycleBox(pair, "target").position, [1, 2, 3]);
    assert.deepEqual(recycleBox(pair, "target").scale, [8, RECYCLE_SIZE_LIMITS[0], 4]);
    // A stays at its place, and has the new size of B.
    const before = recycleBox(present(document.placements[0]), "source");
    assert.deepEqual(recycleBox(pair, "source"), { ...before, scale: [8, RECYCLE_SIZE_LIMITS[0], 4] });
    // A new size for A is a new size for B.
    const grown = withRecycleBoxChanged(moved, id, "source", { scale: [3, 3, 3] });
    assert.deepEqual(recycleBox(present(grown.placements[0]), "target").scale, [3, 3, 3]);
    assert.deepEqual(recycleBox(present(grown.placements[0]), "target").position, [1, 2, 3]);
    // A document of before can give a size for B. It is not read, because B has the size of A.
    const older = { ...pair, target: { ...present(pair.target), scale: [40, 16, 60] as const } };
    assert.deepEqual(recycleBox(older, "target").scale, pair.scale);
    const turned = withRecycleBoxChanged(moved, id, "source", { rotation: [0, 90, 0] });
    assert.deepEqual(recycleBox(present(turned.placements[0]), "source").rotation, [0, 90, 0]);
    assert.deepEqual(recycleBox(present(turned.placements[0]), "target"), recycleBox(pair, "target"));
  });

  it("reads a pair back with its box B, and refuses a box B without its numbers", () => {
    const document = withPlacement(bareSublayer(), newRecyclePair([0, 5, 0]));
    assert.deepEqual(readModDocument(asSaved(document), "document"), withItsFloorBoxes(document));
    const broken = withJsonAt(asSaved(document), ["placements", 0, "target", "scale"], undefined);
    assert.throws(() => readModDocument(broken, "document"), /document\.placements\[0\]\.target\.scale/);
  });
});
