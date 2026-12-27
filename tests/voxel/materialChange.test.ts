/** The changes of material: what an element changes into what. Its fields say it, with the two kinds of names. */

import assert from "node:assert/strict";
import { test } from "node:test";
import { materialChangeOf, slotNameOf } from "../../core/voxel/materials/materialChange.ts";

test("a material change piece gives its targets and its outputs, each different one once", () => {
  // The circuit of the Rhinodrome, where soil and grass become mud.
  const rule = materialChangeOf("VoxelMaterialChangeEditParts", {
    TargetMaterialType: "Soil",
    TargetMaterialTypeSlotId: { $i32: 1 },
    TargetMaterialType1: "Grass",
    TargetMaterialType1SlotId: { $i32: 2 },
    TargetMaterialType2: "Invalid",
    OutputMaterialType: "Mud",
    OutputMaterialTypeSlotId: { $i32: 1 },
    OutputMaterialType1: "Mud",
    OutputMaterialType1SlotId: { $i32: 1 },
    OutputMaterialType2: "Invalid",
  });
  assert.deepEqual(rule?.targets.map(slotNameOf), ["Soil_Type_01", "Grass_Type_02"]);
  assert.deepEqual(rule?.outputs.map(slotNameOf), ["Mud_Type_01"]);
});

test("a material change area uses its own field names", () => {
  const rule = materialChangeOf("VoxelMaterialChangeArea", {
    TargetMtrl_Type: "Grass",
    TargetMaterialTypeSlotId: { $i32: 0 },
    OutMtrl_Type: "Rock",
    OutMaterialTypeSlotId: { $i32: 0 },
    OutMtrl_Type1: "Mud",
    OutMaterialTypeSlotId1: { $i32: 0 },
  });
  assert.deepEqual(rule?.outputs.map(slotNameOf), ["Rock_Type_00", "Mud_Type_00"]);
  assert.equal(materialChangeOf("VoxelFixMapParts", {}), null);
});
