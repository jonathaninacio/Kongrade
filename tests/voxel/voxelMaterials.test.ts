/**
 * Which material of the game each terrain slot shows: the choice itself (made-up presets), then the whole chain on the
 * user's real game (the rhinodrome).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseVoxelMaterial, presetsOfChosenPalette } from "../../editor/viewer/voxelMaterialChoice.ts";
import { readVoxelMaterialLook, readVoxelMaterialPresets } from "../../core/voxel/voxelMaterials.ts";
import { decodeColorTexture, readBc7Texture } from "../../editor/viewer/gameTextures.ts";
import { openConfiguredRomfs } from "../support/gameFiles.ts";

const presets = {
  "*": { Rock: ["Rock252"], Slug: ["Slug000"] },
  Default: { Rock: ["Rock131", "Rock189", "Rock190"], Grass: ["Grass059"] },
  Challenge: { Rock: ["Rock900"] },
};

test("a slot's number picks in its type's list of the object's preset", () => {
  assert.equal(chooseVoxelMaterial(presets, { MaterialPresetKeyName: "Default" }, "Rock_Type_01"), "Rock189");
  assert.equal(chooseVoxelMaterial(presets, { MaterialPresetKeyName: "Challenge" }, "Rock_Type_00"), "Rock900");
  assert.equal(chooseVoxelMaterial(presets, {}, "Grass_Type_00"), "Grass059");
});

test("a chosen palette without a type takes the game's default palette's, not another one's", () => {
  const palettes = { Default: { Snow: ["Snow000"], Rock: ["Rock252"] }, Cave: { Rock: ["Rock063", "Rock066"] } };
  const chosen = presetsOfChosenPalette(palettes, "Cave", "chosen");
  assert.equal(chooseVoxelMaterial(chosen, { MaterialPresetKeyName: "chosen" }, "Rock_Type_01"), "Rock066");
  assert.equal(chooseVoxelMaterial(chosen, { MaterialPresetKeyName: "chosen" }, "Snow_Type_00"), "Snow000");
  assert.equal(chooseVoxelMaterial(chosen, { MaterialPresetKeyName: "chosen" }, "Water_Type_00"), null);
});

test("a placed piece that does not use the binary's material picks with its own type and number", () => {
  const fields = { UseMaterialFromVoxelBinary: { $bool: false }, MaterialType: "Rock", MaterialTypeSlotId: { $i32: 2 } };
  assert.equal(chooseVoxelMaterial(presets, fields, "Rock_Type_03"), "Rock190");
  const fromBinary = { UseMaterialFromVoxelBinary: { $bool: true }, MaterialType: "Invalid", MaterialTypeSlotId: { $i32: 0 } };
  assert.equal(chooseVoxelMaterial(presets, fromBinary, "Rock_Type_01"), "Rock189");
});

test("a missing type comes from the game's default preset; a number past the list takes the first, as the game does", () => {
  assert.equal(chooseVoxelMaterial(presets, {}, "Slug_Type_00"), "Slug000");
  assert.equal(chooseVoxelMaterial(presets, {}, "Rock_Type_07"), "Rock131");
  const ownPast = { UseMaterialFromVoxelBinary: { $bool: false }, MaterialType: "Rock", MaterialTypeSlotId: { $i32: 3 } };
  assert.equal(chooseVoxelMaterial(presets, ownPast, "Grass_Type_00"), "Rock131");
  assert.equal(chooseVoxelMaterial(presets, {}, "Unknown_Type_00"), null);
});

const configured = openConfiguredRomfs();
if ("skipReason" in configured) {
  test("the rhinodrome's materials and textures", { skip: configured.skipReason }, () => {});
} else {
  const { romfs } = configured;

  test("the rhinodrome's presets come from its scene: Default is RaceLevel00", () => {
    const read = readVoxelMaterialPresets(romfs, "RaceLevelStage", 3);
    assert.deepEqual(read["Default"]?.["Rock"], ["Rock131", "Rock189", "Rock190"]);
    assert.ok(read["Challenge"] !== undefined);
    assert.ok((read["*"]?.["Rock"]?.length ?? 0) > 0);
    assert.equal(chooseVoxelMaterial(read, { MaterialPresetKeyName: "Default" }, "Grass_Type_00"), read["Default"]?.["Grass"]?.[0]);
  });

  test("a material gives its colour texture and its average colour", () => {
    const look = readVoxelMaterialLook(romfs, "Rock189");
    assert.equal(look.texture, "Rock189_Alb");
    assert.ok(look.average !== null && look.average.every((value) => value >= 0 && value <= 1));
    assert.ok(look.uvScale.every((value) => value > 0));
  });

  test("glass: the materials drawn with the game's glass model material (the race map's glass blocks), and no other", () => {
    assert.equal(readVoxelMaterialLook(romfs, "Crystal002").glass, true);
    assert.equal(readVoxelMaterialLook(romfs, "Crystal000").glass, false);
    assert.equal(readVoxelMaterialLook(romfs, "Rock189").glass, false);
  });

  test("a material that shares the shader type of another gives that one's textures", () => {
    const mud = readVoxelMaterialLook(romfs, "Mud011");
    assert.equal(mud.texture, "Mud012_Alb");
    assert.equal(mud.packedTexture, "Mud012_Pnrm");
    assert.ok(mud.average !== null);
  });

  test("a material gives how it shines and its packed texture", () => {
    const baseRock = readVoxelMaterialLook(romfs, "BaseRock006");
    assert.equal(baseRock.packedTexture, "BaseRock006_Pnrm");
    assert.ok(Math.abs(baseRock.shine.metalness - 0.8) < 1e-6);
    assert.equal(baseRock.shine.roughness, null);
    const acid = readVoxelMaterialLook(romfs, "Acid000");
    assert.ok(acid.shine.rim !== null && acid.shine.rim.strength === 10 && acid.shine.rim.power === 3);
  });

  test("a packed texture is kept in BC7, put back in row order, from half size down", () => {
    const packed = readBc7Texture(romfs, "BaseRock006_Pnrm", 1);
    assert.equal(packed.width, 256);
    assert.equal(packed.levels[0]?.length, (256 / 4) * (256 / 4) * 16);
    assert.equal(packed.levels.length, 9);
  });

  test("a texture's half-size level decodes without seams at the block edges", () => {
    const texture = decodeColorTexture(romfs, "Rock189_Alb", 1);
    assert.equal(texture.width, 256);
    assert.equal(texture.rgba.length, 256 * 256 * 4);
    let edge = 0;
    let inside = 0;
    for (let y = 0; y < 256; y++) {
      for (let x = 1; x < 256; x++) {
        const a = (y * 256 + x) * 4;
        const step = Math.abs((texture.rgba[a] ?? 0) - (texture.rgba[a - 4] ?? 0));
        if (x % 8 === 0) {
          edge += step;
        } else {
          inside += step;
        }
      }
    }
    const ratio = edge / 32 / (inside / 223);
    assert.ok(ratio < 2.2, `edges ${ratio.toFixed(2)}× the inside`);
  });
}
