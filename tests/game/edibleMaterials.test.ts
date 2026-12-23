/** Which materials DK eats when he breaks them ("IsEatable"), read from the user's game. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readAllVoxelMaterialPresets, readEdibleMaterials, readVoxelMaterialSheet } from "../../core/voxel/voxelMaterials.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

test("in game files: Rock178 is edible (seen in game), a plain rock and the snows set to false are not", (context) => {
  const opened = openConfiguredRomfs();
  if ("skipReason" in opened) {
    context.skip(opened.skipReason);
    return;
  }
  assert.equal(readVoxelMaterialSheet(opened.romfs, "Rock178").edible, true);
  assert.equal(readVoxelMaterialSheet(opened.romfs, "Apple000").edible, true);
  assert.equal(readVoxelMaterialSheet(opened.romfs, "Rock000").edible, false);
  assert.equal(readVoxelMaterialSheet(opened.romfs, "Snow004").edible, false);
  assert.equal(readVoxelMaterialSheet(opened.romfs, "NoSuchMaterial").edible, false);
  const palettes = readAllVoxelMaterialPresets(opened.romfs);
  const edible = readEdibleMaterials(opened.romfs, Object.values(palettes).flatMap((palette) => Object.values(palette).flat()));
  assert.ok(edible.includes("Rock178"));
  assert.ok(!edible.includes("Rock000"));
});
