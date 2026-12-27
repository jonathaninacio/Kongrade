/**
 * Checks which objects of a map the game does not read. The ground of the rhinodrome is already made in its files, so
 * the game does not read the shapes that made it. The ground of the zebra challenge is made when the map loads, so the
 * game reads everything.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { editModeOf } from "../../editor/viewer/gameMap/editModes.ts";
import { ViewerSession } from "../../editor/viewer/session/ViewerSession.ts";
import { testsOnGame } from "../support/gameFiles.ts";

testsOnGame("the sources of a precomputed terrain", ({ romfs }) => {
  const session = new ViewerSession(romfs, null);
  const isShape = (fields: JsonObject): boolean => ["Write", "Erase", "Dig"].includes(String(fields["VoxelEditMode"]));

  test("a precomputed terrain: its shapes and its pieces without an actor are sources", () => {
    const scene = session.openMap("RaceLevelStage", 1, null).scene;
    const voxelList = scene.objects.filter((object) => object.list === "VoxelObjList");
    const shapes = voxelList.filter((object) => isShape(object.fields));
    assert.ok(shapes.length > 0);
    assert.ok(shapes.every((object) => object.ignoredByGame));
    // The tools are there too, because the computed ground has their effect. The wet zones are not.
    const tools = voxelList.filter((object) =>
      object.pieceGeometry === null && object.className !== "VoxelFixMapParts" && !object.className.includes("WetArea"));
    assert.ok(tools.every((object) => object.ignoredByGame));
    const createsActor = (object: (typeof voxelList)[number]): boolean => JSON.stringify(object.fields["IsCreateActor"]) === '{"$bool":true}';
    const fixed = voxelList.filter((object) => object.className === "VoxelFixMapParts");
    assert.ok(fixed.filter((object) => !createsActor(object)).every((object) => object.ignoredByGame));
    assert.ok(fixed.filter(createsActor).every((object) => !object.ignoredByGame));
    assert.ok(scene.objects.filter((object) => object.list === "ObjectList").every((object) => !object.ignoredByGame));
  });

  test("a terrain built when the map loads has no sources", () => {
    const scene = session.openMap("ZebraRocketTimeAttackStage", 1, null).scene;
    assert.ok(scene.objects.some((object) => isShape(object.fields)));
    assert.ok(scene.objects.every((object) => !object.ignoredByGame));
  });

  test("a precomputed terrain: the material change pieces of the voxel list are sources too, even with a geometry", () => {
    const scene = session.openMap("WildLevelStage", 1, null).scene;
    const changes = scene.objects.filter((object) => object.list === "VoxelObjList" && object.className === "VoxelMaterialChangeEditParts");
    assert.ok(changes.length > 0 && changes.some((object) => object.pieceGeometry !== null));
    assert.ok(changes.every((object) => object.ignoredByGame));
  });

  test("the in-game map's own models (MapModel: the floors' partitions) are not drawn as scenery", async () => {
    const scene = session.openMap("WildLevelStage", 1, null).scene;
    const mapModels = scene.objects.filter((object) => object.className === "MapModel");
    assert.equal(mapModels.length, 3);
    assert.ok(mapModels.every((object) => object.modelName === null && editModeOf(object) === "action"));
  });

  test("a piece the game shapes itself reads no geometry, even when its setting names one (marked unused)", () => {
    const scene = session.openMap("WildLevelStage", 1, null).scene;
    const rotating = scene.objects.filter((object) => object.unitName === "WildLevelFragmentRotateParts00");
    assert.ok(rotating.length > 0);
    assert.ok(rotating.every((object) => object.pieceGeometry === null && object.piecePrimitive?.kind === "cylinder" && object.modelName === null));
  });
});
