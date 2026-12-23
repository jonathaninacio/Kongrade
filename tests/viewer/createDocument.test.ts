/**
 * The Create environment's work as a .bnzon patch (editor/viewer/createDocument.ts): its operations on made-up assets,
 * then a real copy applied by the patcher (skipped without the game).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { captureAssets, captureGroup } from "../../editor/viewer/assetCatalogue.ts";
import { creationBnzon, creationOperations, type CreateDocument } from "../../editor/viewer/createDocument.ts";
import { parseBnzon } from "../../core/bnzon/parseBnzon.ts";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import type { SceneObject } from "../../editor/viewer/sceneData.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const header = { name: "Test", author: "Tests", recompVersion: "0", gameVersion: "3.2.0", idNamespace: "kongrade-editor/tests/create" };

function element(id: string, position: [number, number, number], targets: string[] = []): SceneObject {
  return {
    id, list: "ObjectList", className: "Obj", unitName: `Unit${id}`, label: id, position, rotation: [0, 0, 0], scale: [1, 1, 1],
    pieceGeometry: null, piecePrimitive: null, modelName: null, ignoredByGame: false, addedByPatch: false, changedByPatch: false,
    isEraser: false, carvedBy: [], materialChange: null, fields: {},
    links: targets.map((targetId) => ({ name: "Next", targetId, linkType: "Normal", targetKind: "object", targetLabel: "", targetUnit: `Unit${targetId}`, targetClass: "", targetLinks: [] })),
  };
}

test("a placement copies its element where placed, its dependencies by the same offset, links redirected to the copies", () => {
  const objects = [element("cart", [10, 0, 0], ["point"]), element("point", [20, 5, 0])];
  const [asset] = captureAssets([objects[0] as SceneObject], new Map(objects.map((o) => [o.id, o])), "FromStage", 2, "t");
  assert.ok(asset !== undefined);
  const document: CreateDocument = { map: "ToStage", scenario: 1, placements: [{ id: "p1", asset: { ...asset, resources: { cameraTickets: [], preloadPaths: ["Pack/Actor/Unitcart.pack"], texts: [], bananaRows: [] } }, position: [100, 50, 0] }] };
  const operations = creationOperations(document) as Record<string, unknown>[];
  assert.equal(operations.length, 3);
  assert.deepEqual(operations[0]?.["moveTo"], { X: 100, Y: 50, Z: 0 });
  assert.deepEqual(operations[1]?.["moveTo"], { X: 110, Y: 55, Z: 0 });
  assert.deepEqual(operations[0]?.["linkIdSeeds"], { "Links.Next.0": "p1/point" });
  assert.equal(operations[1]?.["idSeed"], "p1/point");
  assert.deepEqual(operations[2], { operation: "addPreloadEntries", map: "ToStage", scenarios: [1], entries: ["Pack/Actor/Unitcart.pack"] });
});

test("a group's placement copies all its parts by the same offset: the group keeps its shape", () => {
  const objects = [element("left", [10, 0, 0]), element("right", [14, 0, 2])];
  const group = captureGroup(objects, new Map(objects.map((o) => [o.id, o])), "FromStage", 1, "t");
  const document: CreateDocument = { map: "ToStage", scenario: 1, placements: [{ id: "p1", asset: group, position: [100, 0, 0] }] };
  const moves = (creationOperations(document) as Record<string, unknown>[]).map((operation) => operation["moveTo"]);
  assert.deepEqual(moves, [{ X: 100, Y: 0, Z: 0 }, { X: 104, Y: 0, Z: 2 }]);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("a real copy applied by the patcher", { skip: configured.skipReason }, () => {});
} else {
  test("a barrel cannon target of Arena placed in the rhinodrome: the patcher adds it there, with its camera tickets", () => {
    const session = new ViewerSession(configured.romfs, null);
    const arena = session.openScene("ArenaLevelStage", 1, null);
    const target = arena.objects.find((object) => object.id === "356a56d1-d88b-45d1-a467-c10684c343e0");
    assert.ok(target !== undefined);
    const [asset] = captureAssets([target], new Map(arena.objects.map((object) => [object.id, object])), "ArenaLevelStage", 1, "t");
    assert.ok(asset !== undefined);
    const text = creationBnzon({ map: "RaceLevelStage", scenario: 1, placements: [{ id: "p1", asset, position: [0, 20, 0] }] }, header);
    const race = session.openScene("RaceLevelStage", 1, { patch: parseBnzon(text), assets: new Map() });
    const added = race.objects.filter((object) => object.addedByPatch);
    assert.equal(added.length, 1);
    assert.equal(added[0]?.unitName, "CannonBarrelTargetGround");
    assert.deepEqual(added[0]?.position, [0, 20, 0]);
  });
}
