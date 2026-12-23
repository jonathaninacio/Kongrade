/** The kind word of the info window's list (editor/viewer/elementKind.ts), the same in View and in Create. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { elementKind } from "../../editor/viewer/elementKind.ts";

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
  assert.equal(elementKind(element({ list: "VoxelObjList", piecePrimitive: { kind: "cube", slot: "Rock_Type_00" } as never })), "Piece");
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
