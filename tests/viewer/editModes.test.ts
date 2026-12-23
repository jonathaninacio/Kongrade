/**
 * The mode of each element of a map, and the simple shapes of boxes and terrain shapes.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { editModeOf, simpleShapeOf, terrainToolRole } from "../../editor/viewer/editModes.ts";
import type { SceneObject } from "../../editor/viewer/sceneData.ts";

function element(list: string, className: string, fields: Record<string, unknown> = {}, pieceGeometry: string | null = null): SceneObject {
  return {
    id: "x",
    list,
    className,
    unitName: className,
    label: className,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    pieceGeometry,
    piecePrimitive: null,
    modelName: null,
    ignoredByGame: false,
    addedByPatch: false,
    changedByPatch: false,
    isEraser: false,
    carvedBy: [],
    materialChange: null,
    links: [],
    fields,
  };
}

test("each element goes to its mode", () => {
  // What the game draws: terrain pieces, and objects that have a model.
  assert.equal(editModeOf(element("VoxelObjList", "VoxelFixMapParts", {}, "RaceLevelParts05")), "scene");
  assert.equal(editModeOf(element("ObjectList", "VoxelBreakFragmentMapParts", {}, "BlocMonte1")), "scene");
  for (const object of ["Npc2AnimalTalkerMonkeyMiner", "BananamondSub", "BreakMapParts", "CannonBarrelSwitch", "DoorSun"]) {
    assert.equal(editModeOf({ ...element("ObjectList", object), modelName: object }), "scene", object);
  }
  // A piece the game shapes itself (no geometry file) is drawn by the game.
  const glassCube = { ...element("VoxelObjList", "VoxelFixMapParts"), piecePrimitive: { kind: "cube", slot: "Crystal_Type_01" } } as const;
  assert.equal(editModeOf(glassCube), "scene");
  // What makes the terrain: shapes, tools, eraser pieces.
  assert.equal(editModeOf(element("VoxelObjList", "SphereWrite")), "source");
  assert.equal(editModeOf(element("VoxelObjList", "VoxelObjectProcedureRainfall2")), "source");
  assert.equal(editModeOf(element("VoxelObjList", "VoxelMaterialChangeArea")), "source");
  assert.equal(editModeOf({ ...element("VoxelObjList", "VoxelFixMapParts", {}, "Gomme"), isEraser: true }), "source");
  // Invisible volumes: the area list, and the wet zones of the voxel list.
  assert.equal(editModeOf(element("AreaList", "DeathArea")), "area");
  assert.equal(editModeOf(element("VoxelObjList", "VoxelPartsWriterWetArea")), "area");
  // Logic, and the objects without a model.
  for (const action of ["SwitchAnd", "AllDeadWatcher", "FloorIntroCamera", "EffectObj", "SphereLightActor", "MissionPoint"]) {
    assert.equal(editModeOf({ ...element("ObjectList", action), modelName: "AnyModel" }), "action", action);
  }
  assert.equal(editModeOf(element("ObjectList", "PlayerStartObj")), "action");
  assert.equal(editModeOf(element("ObjectList", "RecycleVoxel")), "scene");
});

test("each terrain tool gets its role", () => {
  assert.equal(terrainToolRole(element("VoxelObjList", "SphereWrite", { VoxelEditMode: "Write" })), "add");
  assert.equal(terrainToolRole(element("VoxelObjList", "CylinderErase", { VoxelEditMode: "Erase" })), "dig");
  assert.equal(terrainToolRole(element("VoxelObjList", "SphereDig", { VoxelEditMode: "Dig" })), "dig");
  assert.equal(terrainToolRole(element("VoxelObjList", "VoxelObjectProcedureRainfall2", { VoxelEditMode: { $i32: 3 } })), "rain");
  assert.equal(terrainToolRole(element("VoxelObjList", "VoxelMaterialChangeArea")), "paint");
  assert.equal(terrainToolRole(element("VoxelObjList", "VoxelPartsWriterWetArea")), "wet");
  assert.equal(terrainToolRole(element("VoxelObjList", "SphereSimplifyOff", { VoxelEditMode: "SimplifyOff" })), "hint");
});

test("boxes and terrain shapes get a simple shape; pieces and markers do not", () => {
  assert.deepEqual(simpleShapeOf(element("AreaList", "DeathArea", { ModelName: "AreaCubeCenter" })), { kind: "cube", size: 10, origin: "center" });
  assert.deepEqual(simpleShapeOf(element("AreaList", "X", { ModelName: "AreaCylinderBottom" })), { kind: "cylinder", size: 10, origin: "bottom" });
  assert.deepEqual(simpleShapeOf(element("VoxelObjList", "X", { ModelName: "AreaCubeTop" })), { kind: "cube", size: 10, origin: "top" });
  assert.deepEqual(simpleShapeOf(element("VoxelObjList", "SphereWrite", { SdfType: "Sphere" })), { kind: "sphere", size: 2, origin: "center" });
  assert.equal(simpleShapeOf(element("VoxelObjList", "VoxelFixMapParts", {}, "RaceLevelParts05")), null);
  assert.equal(simpleShapeOf(element("ObjectList", "BananamondSub")), null);
});

test("what the game does not read goes to the source mode, whatever its kind", () => {
  assert.equal(editModeOf({ ...element("VoxelObjList", "VoxelFixMapParts", {}, "RaceLevelParts05"), ignoredByGame: true }), "source");
  assert.equal(editModeOf({ ...element("VoxelObjList", "SphereWrite"), ignoredByGame: true }), "source");
});

test("the sky and distant views: the DistantViewParts class, or a unit named …DistantView…", async () => {
  const { isDistantView } = await import("../../editor/viewer/editModes.ts");
  assert.equal(isDistantView({ className: "FixMapParts", unitName: "WildLevelDistantView08" }), true);
  assert.equal(isDistantView({ className: "DistantViewParts", unitName: "WildLevelOnOffDistantView00" }), true);
  assert.equal(isDistantView({ className: "FixMapParts", unitName: "WildLevelModel50" }), false);
});
