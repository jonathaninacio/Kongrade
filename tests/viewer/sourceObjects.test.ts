/**
 * What the game does not read (editor/viewer/viewerSession.ts, `SceneObject.ignoredByGame`): in the rhinodrome, whose
 * terrain is precomputed, the shapes and tools of the voxel list and the terrain pieces whose "IsCreateActor" is false;
 * in the zebra challenge, whose terrain is built when the map loads, nothing.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { ViewerSession } from "../../editor/viewer/viewerSession.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the sources of a precomputed terrain", { skip: configured.skipReason }, () => {});
} else {
  const session = new ViewerSession(configured.romfs, null);
  const isShape = (fields: Readonly<Record<string, unknown>>): boolean => ["Write", "Erase", "Dig"].includes(String(fields["VoxelEditMode"]));

  test("a precomputed terrain: its shapes and its pieces without an actor are sources", () => {
    const scene = session.openScene("RaceLevelStage", 1, null);
    const voxelList = scene.objects.filter((object) => object.list === "VoxelObjList");
    const shapes = voxelList.filter((object) => isShape(object.fields));
    assert.ok(shapes.length > 0);
    assert.ok(shapes.every((object) => object.ignoredByGame));
    // The tools too (their effect is in the precomputed terrain), the wet zones apart.
    const tools = voxelList.filter((object) => object.pieceGeometry === null && object.className !== "VoxelFixMapParts" && !object.className.includes("WetArea"));
    assert.ok(tools.every((object) => object.ignoredByGame));
    const createsActor = (object: (typeof voxelList)[number]): boolean => JSON.stringify(object.fields["IsCreateActor"]) === '{"$bool":true}';
    const fixed = voxelList.filter((object) => object.className === "VoxelFixMapParts");
    assert.ok(fixed.filter((object) => !createsActor(object)).every((object) => object.ignoredByGame));
    assert.ok(fixed.filter(createsActor).every((object) => !object.ignoredByGame));
    assert.ok(scene.objects.filter((object) => object.list === "ObjectList").every((object) => !object.ignoredByGame));
  });

  test("a terrain built when the map loads has no sources", () => {
    const scene = session.openScene("ZebraRocketTimeAttackStage", 1, null);
    assert.ok(scene.objects.some((object) => isShape(object.fields)));
    assert.ok(scene.objects.every((object) => !object.ignoredByGame));
  });

  test("a precomputed terrain: the material change pieces of the voxel list are sources too, even with a geometry", () => {
    const scene = session.openScene("WildLevelStage", 1, null);
    const changes = scene.objects.filter((object) => object.list === "VoxelObjList" && object.className === "VoxelMaterialChangeEditParts");
    assert.ok(changes.length > 0 && changes.some((object) => object.pieceGeometry !== null));
    assert.ok(changes.every((object) => object.ignoredByGame));
  });

  test("the in-game map's own models (MapModel: the floors' partitions) are not drawn as scenery", async () => {
    const { editModeOf } = await import("../../editor/viewer/editModes.ts");
    const scene = session.openScene("WildLevelStage", 1, null);
    const mapModels = scene.objects.filter((object) => object.className === "MapModel");
    assert.equal(mapModels.length, 3);
    assert.ok(mapModels.every((object) => object.modelName === null && editModeOf(object) === "action"));
  });

  test("a piece the game shapes itself reads no geometry, even when its setting names one (marked unused)", () => {
    const scene = session.openScene("WildLevelStage", 1, null);
    const rotating = scene.objects.filter((object) => object.unitName === "WildLevelFragmentRotateParts00");
    assert.ok(rotating.length > 0);
    assert.ok(rotating.every((object) => object.pieceGeometry === null && object.piecePrimitive?.kind === "cylinder" && object.modelName === null));
  });
}
