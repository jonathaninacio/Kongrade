/**
 * The settings of a material rainfall (editor/viewer/rainfall.ts), read from an element's tagged fields.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readRainfall } from "../../editor/viewer/rainfall.ts";

test("a rainfall's settings are read from its fields", () => {
  const settings = readRainfall({
    className: "VoxelObjectProcedureRainfall2",
    fields: {
      CheckInterval: { $f32: 1 },
      CheckIntervalRandomRange: { $f32: 2.5 },
      ShapeWidth: { $f32: 3 },
      ShapeHeight: { $f32: 4 },
      EditThresholdDegree: { $f32: 45 },
      CeilCheckLength: { $f32: 20 },
      IsUseHitNormal: { $bool: false },
      TargetMaterialType: "Rock",
      TargetMaterialTypeSlotId: { $i32: 1 },
      MaterialType: "Rock",
      MaterialTypeSlotId: { $i32: 8 },
      VoxelEditMode: { $i32: 3 },
    },
  });
  assert.ok(settings !== null);
  assert.equal(settings.interval, 1);
  assert.equal(settings.intervalJitter, 2.5);
  assert.equal(settings.slopeLimit, 45);
  assert.equal(settings.followsSurface, false);
  assert.equal(settings.target, "Rock_Type_01");
  assert.equal(settings.material, "Rock_Type_08");
  assert.equal(settings.effect, "paint");
});

test("a rainfall on any material, adding matter; other elements are not rainfalls", () => {
  const settings = readRainfall({ className: "VoxelObjectProcedureRainfall2", fields: { TargetMaterialType: "Invalid", VoxelEditMode: { $i32: 0 } } });
  assert.equal(settings?.target, null);
  assert.equal(settings?.effect, "add");
  assert.equal(readRainfall({ className: "CubeWrite", fields: {} }), null);
});
