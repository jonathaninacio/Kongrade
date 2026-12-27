/** A material described in words, for a person or an AI. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { VoxelMaterialLook, VoxelMaterialSheet } from "../../core/voxel/materials/materialTypes.ts";
import { colourName, materialColour } from "../../editor/viewer/materials/materialColour.ts";
import { describeMaterial } from "../../editor/viewer/materials/materialDescription.ts";

test("a colour in words: its hue, how light and how vivid (measured colours of the game's materials)", () => {
  assert.equal(colourName([0.994, 0.436, 0.179]), "Bright orange"); // Soil044
  assert.equal(colourName([0.94, 0.798, 0.53]), "Beige"); // Soil045
  assert.equal(colourName([0.061, 0.128, 0.149]), "Very dark blue-green"); // Iron002
  assert.equal(colourName([0.467, 0.484, 0.472]), "Grey"); // Rock131
  assert.equal(colourName([0.266, 0.174, 0.047]), "Dark brown"); // Rock177, Arena's ochre rock
  // A very dark colour that is still green, and not black.
  assert.equal(colourName([0.052, 0.095, 0.051]), "Very dark green"); // Grass002
  assert.equal(colourName([0.02, 0.02, 0.02]), "Black");
  assert.equal(colourName([0.95, 0.95, 0.94]), "White");
});

test("the colour is the texture's mean times the tint; without a texture, the game's average times the tint", () => {
  const look: VoxelMaterialLook = {
    material: "Test",
    texture: "Test_Alb",
    average: [1, 1, 1],
    uvScale: [1, 1],
    packedTexture: null,
    shine: { metalness: 0, roughness: null, rim: null },
    glass: false,
    tint: [0.5, 1, 1],
  };
  const texture = { name: "Test_Alb", width: 2, height: 1, rgba: new Uint8Array([255, 0, 0, 255, 255, 255, 255, 255]) };
  assert.deepEqual(materialColour(look, texture), [0.5, 0.5, 0.5]);
  assert.deepEqual(materialColour(look, null), [0.5, 1, 1]);
  assert.equal(materialColour({ ...look, average: null }, null), null);
});

test("the settings grouped: breaking, DK, feel, danger, the rest", () => {
  const sheet = (behaviour: VoxelMaterialSheet["behaviour"], innerMaterial: string | null = null, edible = false): VoxelMaterialSheet =>
    ({ material: "Test", type: "Test", innerMaterial, behaviour, edible });
  const iron = describeMaterial(
    sheet(
      {
        DynamicsMaterialName: "Metal",
        ElectroType: "Conductor",
        FlattenType: "Disable",
        HardnessType: "Unbreakable",
        SlipType: "SlipHard",
      },
      "Under",
    ),
    null,
    null,
  );
  assert.deepEqual(iron.breaking, ["Unbreakable, even by explosions"]);
  // Nobody can break this material, so nothing is dug, whatever is under it.
  assert.equal(iron.whenDug, "Cannot be broken");
  // On this metal, DK slides down the walls, and the snow that he throws breaks.
  assert.deepEqual(iron.dk, ["Slides down its walls: cannot climb them", "Chunks thrown on it break"]);
  assert.deepEqual(iron.feel, ["Metal", "Carries electricity"]);
  assert.deepEqual([iron.danger, iron.other], [[], []]);
  const soil = describeMaterial(sheet({ HardnessType: "HardnessLv1", StickType: "Stick" }, "Soil045", true), [1, 0.4, 0.2], [0.94, 0.8, 0.53]);
  assert.deepEqual(soil.whenDug, { material: "Soil045", colour: { rgb: [0.94, 0.8, 0.53], name: "Beige" } });
  assert.deepEqual(soil.dk, ["Can climb it", "Eats its chunks", "Its chunks stick where they are thrown"]);
  // Without a hardness, a material can be broken, and its chunks do not stick.
  const rock = describeMaterial(sheet({ DulationCount: 3 }), null, null);
  assert.deepEqual(rock.breaking, ["Breaks into chunks when hit", "Its chunks last 3 hits"]);
  assert.deepEqual(rock.dk, ["Can climb it", "Its chunks do not stick"]);
  assert.equal(rock.whenDug, "No other material under it");
  const lava = describeMaterial(sheet({ HeatType: "Heat", ExplodeType: "ExplodeGold", NewSetting: 2 }), null, null);
  assert.deepEqual(lava.danger, ["Burns DK when he hits or touches it"]);
  assert.deepEqual(lava.feel, ["Hot: a cold chunk (snow) turns it into obsidian"]);
  // A setting that has no words yet is still shown, with its name in the game.
  assert.deepEqual(lava.other, ["Its chunks burst into gold when they hit something", "NewSetting: 2"]);
  // The melon fills the Bananza gauge. The glue takes every chunk, but it does not hold DK.
  const melon = describeMaterial(
    {
      ...sheet({ HardnessType: "HardnessLv1", IsEnableSuction: false, StickType: "NoStickBothAndBurst" }, "Melon001", true),
      type: "Energy",
    },
    null,
    null,
  );
  assert.deepEqual(melon.dk, ["Can climb it", "Eats it: refills the Bananza gauge", "Its chunks burst when thrown"]);
  const glue = describeMaterial(sheet({ HardnessType: "Unbreakable", StickType: "StickBoth" }), null, null);
  assert.deepEqual(glue.dk, ["Can climb it", "Everything thrown sticks on it, even chunks that stick nowhere else"]);
});
