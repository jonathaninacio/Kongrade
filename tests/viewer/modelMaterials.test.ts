/** The parts of a model take their materials in one palette, because the game reads one palette for a piece. */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { VoxelMaterialPresets } from "../../core/voxel/materials/materialTypes.ts";
import type { ImportedModelElement } from "../../editor/viewer/document/importedModel.ts";
import { paletteOfParts, withPartMaterial } from "../../editor/viewer/document/modelMaterials.ts";

const PALETTES: VoxelMaterialPresets = {
  Default: { Rock: ["Rock000"], Money: ["Money000"] },
  Lagoon: { Rock: ["Rock131", "Rock189"], Sand: ["Sand001"] },
  // The game writes "Dummy000" in a slot that it leaves empty.
  Ice: { Rock: ["Rock020", "Dummy000"], Snow: ["Snow021"] },
};

function part(name: string, material: string, palette: string | null = "Lagoon"): ImportedModelElement {
  return { name, material, palette, triangles: "" };
}

const HOUSE = [part("Walls", "Rock_Type_01"), part("Roof", "Money_Type_00"), part("Garden", "Sand_Type_00")];

test("a material of the same palette changes only its part", () => {
  const { elements, lost } = withPartMaterial(HOUSE, 2, { slot: "Rock_Type_00", palette: "Lagoon" }, PALETTES);
  assert.deepEqual(elements.map(({ material }) => material), ["Rock_Type_01", "Money_Type_00", "Rock_Type_00"]);
  assert.deepEqual(lost, []);
});

test("a material of another palette takes all the parts there, and an empty slot becomes rock", () => {
  const { elements, lost } = withPartMaterial(HOUSE, 2, { slot: "Snow_Type_00", palette: "Ice" }, PALETTES);
  // "Ice" has no gold of its own: the game then takes it from the usual palette.
  assert.deepEqual(elements.map(({ material }) => material), ["Rock_Type_00", "Money_Type_00", "Snow_Type_00"]);
  assert.deepEqual(elements.map(({ palette }) => palette), ["Ice", "Ice", "Ice"]);
  assert.deepEqual(lost, ["Walls"]);
});

test("the palette of a model is the one of its first part that has one, as the export takes it", () => {
  assert.equal(paletteOfParts([part("A", "Rock_Type_00", null), part("B", "Rock_Type_00", "Ice"), part("C", "Rock_Type_00")]), "Ice");
  assert.equal(paletteOfParts([part("A", "Rock_Type_00", null)]), null);
});
