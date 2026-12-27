/** The word that says the kind of an element in the lists of View and Create. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { elementKind } from "../../editor/viewer/gameMap/elementKind.ts";

const element = (fields: Partial<Parameters<typeof elementKind>[0]>): Parameters<typeof elementKind>[0] => ({
  list: "ObjectList",
  className: "",
  unitName: "",
  pieceGeometry: null,
  fields: {},
  ...fields,
});

test("a piece, an eraser, the terrain tools by their role, an area, an NPC, a switch, a camera, the sky, the rest", () => {
  assert.equal(elementKind(element({ list: "VoxelObjList", pieceGeometry: "RaceLevelParts04" })), "Piece");
  assert.equal(elementKind(element({ pieceGeometry: "Eraser00", isEraser: true })), "Eraser");
  assert.equal(elementKind(element({ list: "VoxelObjList", piecePrimitive: { kind: "cube", slot: "Rock_Type_00" } })), "Piece");
  assert.equal(elementKind(element({ list: "VoxelObjList", className: "VoxelSdfEditParts", fields: { VoxelEditMode: "Write" } })), "Write");
  assert.equal(elementKind(element({ list: "VoxelObjList", className: "VoxelSdfEditParts", fields: { VoxelEditMode: "Erase" } })), "Dig");
  assert.equal(elementKind(element({ list: "VoxelObjList", className: "VoxelShapeRainfallArea" })), "Rain");
  assert.equal(elementKind(element({ list: "VoxelObjList", className: "VoxelMaterialChangeArea" })), "Paint");
  assert.equal(elementKind(element({ list: "AreaList", className: "DeathArea" })), "Area");
  assert.equal(elementKind(element({ className: "NpcMonkey", modelName: "NpcMonkey" })), "NPC");
  assert.equal(elementKind(element({ className: "SwitchAnd" })), "Switch");
  assert.equal(elementKind(element({ className: "IntroCamera" })), "Camera");
  assert.equal(elementKind(element({ className: "DistantViewParts", modelName: "Clouds" })), "Sky");
  assert.equal(elementKind(element({ className: "Barrel", modelName: "Barrel" })), "Object");
  assert.equal(elementKind(element({ className: "PlayerStart" })), "Marker");
});
