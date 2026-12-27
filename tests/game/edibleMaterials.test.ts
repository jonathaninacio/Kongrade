/** The materials that DK eats when he breaks them ("IsEatable"), as the game of the user says. */

import assert from "node:assert/strict";
import { readEdibleMaterials, readVoxelMaterialSheet } from "../../core/voxel/materials/materialSheet.ts";
import { readAllVoxelMaterialPresets } from "../../core/voxel/materials/palettes.ts";
import { testOnGame } from "../support/gameFiles.ts";

testOnGame("in game files: Rock178 is edible, a plain rock and the snows set to false are not", ({ romfs }) => {
  assert.equal(readVoxelMaterialSheet(romfs, "Rock178").edible, true);
  assert.equal(readVoxelMaterialSheet(romfs, "Apple000").edible, true);
  assert.equal(readVoxelMaterialSheet(romfs, "Rock000").edible, false);
  assert.equal(readVoxelMaterialSheet(romfs, "Snow004").edible, false);
  assert.equal(readVoxelMaterialSheet(romfs, "NoSuchMaterial").edible, false);
  const palettes = readAllVoxelMaterialPresets(romfs);
  const edible = readEdibleMaterials(romfs, Object.values(palettes).flatMap((palette) => Object.values(palette).flat()));
  assert.ok(edible.includes("Rock178"));
  assert.ok(!edible.includes("Rock000"));
});
