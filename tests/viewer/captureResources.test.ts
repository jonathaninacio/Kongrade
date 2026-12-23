/**
 * What a captured element needs besides its links (editor/viewer/captureResources.ts): the rules on made-up data, then
 * the lagoon's barrel cannons read from the game (skipped without it).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { preloadLinesOf, resourcesOf } from "../../editor/viewer/captureResources.ts";
import { captureAssets } from "../../editor/viewer/assetCatalogue.ts";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("preload lines: those whose file name starts with an owner's name and a dot (not a longer name)", () => {
  const lines = ["Pack/Actor/CannonBarrel.pack", "Pack/Actor/CannonBarrelSwitch.pack", "Model/CannonBarrel.CannonBarrel.bfres", "AS/CannonBarrel.root.asb", "Voxel/Geometry/Rock.vgeob"];
  assert.deepEqual(preloadLinesOf(lines, ["CannonBarrel", ""]), ["Pack/Actor/CannonBarrel.pack", "Model/CannonBarrel.CannonBarrel.bfres", "AS/CannonBarrel.root.asb"]);
});

test("preload lines by the names an element gives: not the map's own name, not the names every actor shares", () => {
  const lines = ["Event/EventFlow/MonkeyFisherLakeLevel3.dev.bfevfl", "Stage/StageParam/LakeLevelStage.al__StageParam.bgyml", "Voxel/VoxelMeshLodParam/Default.al__VoxelMeshLodParam.bgyml", "Pack/Actor/LifeItem.pack"];
  assert.deepEqual(preloadLinesOf(lines, ["MonkeyFisherLakeLevel3", "LakeLevelStage", "Default", "LifeItem"], "LakeLevelStage"), [
    "Event/EventFlow/MonkeyFisherLakeLevel3.dev.bfevfl",
    "Pack/Actor/LifeItem.pack",
  ]);
});

test("resources: tickets, texts and banana lines by Id, each owner once", () => {
  const owners = [
    { id: "a", unitName: "Npc", modelName: "NpcModel", pieceGeometry: null },
    { id: "b", unitName: "Bananamond", modelName: null, pieceGeometry: null },
    { id: "a", unitName: "Npc", modelName: "NpcModel", pieceGeometry: null },
  ];
  const resources = resourcesOf(owners, "Map", {
    tickets: new Map([["a", 2]]),
    preload: ["Pack/Actor/Npc.pack", "Model/NpcModel.NpcModel.bfres", "Pack/Actor/Other.pack"],
    texts: new Map([["a", [{ file: "StageMsg/X/SimpleNpcEvent.msbt", label: "a_TalkBalloon" }]]]),
    bananas: new Map([["b", "Lake.ss__BananamondInfoList.bgyml"]]),
  });
  assert.deepEqual(resources.cameraTickets, [{ objectId: "a", count: 2 }]);
  assert.deepEqual(resources.preloadPaths, ["Pack/Actor/Npc.pack", "Model/NpcModel.NpcModel.bfres"]);
  assert.equal(resources.texts.length, 1);
  assert.deepEqual(resources.bananaRows, [{ member: "Lake.ss__BananamondInfoList.bgyml", objectId: "b" }]);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the lagoon's barrel cannons, read from the game", { skip: configured.skipReason }, () => {});
} else {
  test("a lagoon barrel cannon: its demo register exists only in its link; its tickets and files are found", () => {
    const session = new ViewerSession(configured.romfs, null);
    const scene = session.openScene("LakeLevelStage", 1, null);
    const byId = new Map(scene.objects.map((object) => [object.id, object]));
    const cannon = scene.objects.find((object) => object.id === "ceab3aca-88f9-4a4b-a8c4-b5509d9b713d");
    assert.ok(cannon !== undefined);
    const [asset] = captureAssets([cannon], byId, "LakeLevelStage", 1, "now");
    assert.ok(asset !== undefined);
    assert.ok(asset.linkedTargets.some((target) => target.unitName === "DemoRegister" && target.link === "LinkAddDemoRegister"));
    assert.deepEqual(asset.missingTargets, []);
    const owners = [
      { id: cannon.id, unitName: cannon.unitName, modelName: cannon.modelName, pieceGeometry: null },
      ...asset.linkedTargets.map((target) => ({ id: target.id, unitName: target.unitName, modelName: null, pieceGeometry: null })),
    ];
    const { resources, objects } = session.captureResources(owners);
    assert.ok(resources.cameraTickets.some((entry) => entry.objectId === cannon.id && entry.count === 2));
    assert.ok(resources.preloadPaths.includes("Pack/Actor/CannonBarrel.pack"));
    // The cannon as the map writes it: with its links and the demo register's copy inside.
    assert.ok(JSON.stringify(objects[cannon.id]).includes("15d73bdc-5bf4-4438-9a99-f094422c2657"));
  });

  // The lagoon's preload list names the NPC's event flow by a development name ("….dev.bfevfl") the game does not ship
  // (it has no ".dev." file at all, only "Event/EventFlow/MonkeyFisherLakeLevel3.bfevfl.zs"): the patcher would refuse
  // such a line, so the capture leaves it out. The line is still found by the NPC's fields (the made-up test above).
  test("a lagoon NPC: its event flow's preload line is left out (no such file), and its item box's item is named by the box's pack", () => {
    const session = new ViewerSession(configured.romfs, null);
    const scene = session.openScene("LakeLevelStage", 1, null);
    const ownerOf = (unit: string): { id: string; unitName: string; modelName: string | null; pieceGeometry: string | null }[] => {
      const object = scene.objects.find((candidate) => candidate.unitName === unit);
      assert.ok(object !== undefined, unit);
      return [{ id: object.id, unitName: object.unitName, modelName: object.modelName, pieceGeometry: object.pieceGeometry }];
    };
    const fisher = session.captureResources(ownerOf("Npc2AnimalTalkerMonkeyFisher")).resources;
    assert.ok(!fisher.preloadPaths.some((path) => path.includes(".dev.")));
    assert.ok(fisher.preloadPaths.includes("Pack/Actor/Npc2AnimalTalkerMonkeyFisher.pack"));
    assert.ok(configured.romfs.has("Event/EventFlow/MonkeyFisherLakeLevel3.bfevfl.zs"));
    assert.ok(!fisher.preloadPaths.some((path) => path.includes("LakeLevelStage")));
    const box = session.captureResources(ownerOf("ItemBox")).resources;
    assert.ok(box.preloadPaths.includes("Pack/Actor/LifeItem.pack"));
  });
}
