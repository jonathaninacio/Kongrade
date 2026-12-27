/**
 * Checks what a captured element needs in another map: its cameras, its files, its texts and its line in the lists of
 * bananas.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { resourcesOf } from "../../editor/viewer/gameMap/captureResources.ts";
import { linesWithNames } from "../../editor/viewer/gameMap/usedNames.ts";
import { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { captured } from "../support/capture.ts";
import { testsOnGame } from "../support/gameFiles.ts";

test("preload lines: those whose file name starts with an owner's name and a dot (not a longer name)", () => {
  const lines = [
    "Pack/Actor/CannonBarrel.pack",
    "Pack/Actor/CannonBarrelSwitch.pack",
    "Model/CannonBarrel.CannonBarrel.bfres",
    "AS/CannonBarrel.root.asb",
    "Voxel/Geometry/Rock.vgeob",
  ];
  assert.deepEqual(linesWithNames(lines, ["CannonBarrel", ""], "Map"), [
    "Pack/Actor/CannonBarrel.pack",
    "Model/CannonBarrel.CannonBarrel.bfres",
    "AS/CannonBarrel.root.asb",
  ]);
});

test("preload lines by the names an element gives: not the map's own name, not the names every actor shares", () => {
  const lines = [
    "Event/EventFlow/MonkeyFisherLakeLevel3.dev.bfevfl",
    "Stage/StageParam/LakeLevelStage.al__StageParam.bgyml",
    "Voxel/VoxelMeshLodParam/Default.al__VoxelMeshLodParam.bgyml",
    "Pack/Actor/LifeItem.pack",
  ];
  assert.deepEqual(linesWithNames(lines, ["MonkeyFisherLakeLevel3", "LakeLevelStage", "Default", "LifeItem"], "LakeLevelStage"), [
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

testsOnGame("the lagoon's barrel cannons, read from the game", ({ romfs }) => {
  test("a lagoon barrel cannon: its demo register exists only in its link; its tickets and files are found", () => {
    const session = new ViewerSession(romfs, null);
    const scene = session.openMap("LakeLevelStage", 1, null).scene;
    const cannon = scene.objects.find((object) => object.id === "ceab3aca-88f9-4a4b-a8c4-b5509d9b713d");
    assert.ok(cannon !== undefined);
    const asset = captured([cannon.id], scene.objects);
    assert.ok(asset.linkedTargets.some((target) => target.unitName === "DemoRegister" && target.link === "LinkAddDemoRegister"));
    assert.deepEqual(asset.missingTargets, []);
    const owners = [
      { id: cannon.id, unitName: cannon.unitName, modelName: cannon.modelName, pieceGeometry: null },
      ...asset.linkedTargets.map((target) => ({ id: target.id, unitName: target.unitName, modelName: null, pieceGeometry: null })),
    ];
    const { resources, objects } = session.map.captureResources(owners);
    assert.ok(resources.cameraTickets.some((entry) => entry.objectId === cannon.id && entry.count === 2));
    assert.ok(resources.preloadPaths.includes("Pack/Actor/CannonBarrel.pack"));
    // The map writes the demo register inside the link of the cannon.
    assert.ok(JSON.stringify(objects[cannon.id]).includes("15d73bdc-5bf4-4438-9a99-f094422c2657"));
  });

  // The list of the lagoon names a file that the game does not have: "MonkeyFisherLakeLevel3.dev.bfevfl". The patcher
  // refuses such a line, so the capture leaves it out.
  test("a lagoon NPC: its event flow's preload line is left out (no such file), and its item box's item is named by the box's pack", () => {
    const session = new ViewerSession(romfs, null);
    const scene = session.openMap("LakeLevelStage", 1, null).scene;
    const ownerOf = (unit: string): { id: string; unitName: string; modelName: string | null; pieceGeometry: string | null }[] => {
      const object = scene.objects.find((candidate) => candidate.unitName === unit);
      assert.ok(object !== undefined, unit);
      return [{ id: object.id, unitName: object.unitName, modelName: object.modelName, pieceGeometry: object.pieceGeometry }];
    };
    const fisher = session.map.captureResources(ownerOf("Npc2AnimalTalkerMonkeyFisher")).resources;
    assert.ok(!fisher.preloadPaths.some((path) => path.includes(".dev.")));
    assert.ok(fisher.preloadPaths.includes("Pack/Actor/Npc2AnimalTalkerMonkeyFisher.pack"));
    assert.ok(romfs.has("Event/EventFlow/MonkeyFisherLakeLevel3.bfevfl.zs"));
    assert.ok(!fisher.preloadPaths.some((path) => path.includes("LakeLevelStage")));
    const box = session.map.captureResources(ownerOf("ItemBox")).resources;
    assert.ok(box.preloadPaths.includes("Pack/Actor/LifeItem.pack"));
  });
});
