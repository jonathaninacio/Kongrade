/**
 * What the AI reads of the materials: the same lists as in the material window, with the sheet of a material in words.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import type { JsonObject } from "../../core/formats/json.ts";
import { PALETTE_LIMIT, type VoxelMaterialLook, type VoxelMaterialPresets, type VoxelMaterialSheet } from "../../core/voxel/materials/materialTypes.ts";
import { type MaterialChosen, type MaterialContext, withMaterialChosen } from "../../editor/viewer/aiActions/chooseMaterial.ts";
import { materialList, type MaterialReader } from "../../editor/viewer/aiActions/describe/materialList.ts";
import { customRainOf, newCustomRain } from "../../editor/viewer/blocks/customRain.ts";
import { newVoxelSolid, voxelSolidOf } from "../../editor/viewer/blocks/voxelSolid.ts";
import { modelKey } from "../../editor/viewer/document/importedModel.ts";
import type { ModDocument } from "../../editor/viewer/document/modDocument.ts";
import { newSublayer } from "../../editor/viewer/document/newMod.ts";
import { withPlacement } from "../../editor/viewer/document/placementList.ts";
import { capturedElement } from "../support/capturedElement.ts";
import { inventedAsset } from "../support/inventedAsset.ts";
import { jsonAt, objectsAt } from "../support/jsonQuery.ts";

const PLAIN_LOOK: Omit<VoxelMaterialLook, "material" | "average"> = {
  texture: null,
  uvScale: [1, 1],
  packedTexture: null,
  shine: { metalness: 0, roughness: null, rim: null },
  glass: false,
  tint: null,
};

const PALETTES: VoxelMaterialPresets = {
  Default: { Rock: ["Rock000", "Rock001"], Grass: ["Grass000"] },
  Lagoon: { Rock: ["Rock131"] },
};

const SHEETS: Readonly<Record<string, VoxelMaterialSheet>> = {
  Rock000: { material: "Rock000", type: "Rock", innerMaterial: "Rock001", behaviour: { HardnessType: "HardnessLv2" }, edible: false },
  Rock001: { material: "Rock001", type: "Rock", innerMaterial: null, behaviour: { HardnessType: "Unbreakable" }, edible: false },
  Rock131: { material: "Rock131", type: "Rock", innerMaterial: null, behaviour: { HeatType: "Heat" }, edible: true },
  Grass000: { material: "Grass000", type: "Grass", innerMaterial: null, behaviour: {}, edible: false },
};

const reader: MaterialReader = {
  palettes: () => Promise.resolve(PALETTES),
  sheet: (material) => {
    const sheet = SHEETS[material];
    return sheet === undefined ? Promise.reject(new Error("unknown")) : Promise.resolve(sheet);
  },
  // An orange material without a texture. Its colour is its average.
  look: (material) => Promise.resolve({ ...PLAIN_LOOK, material, average: [1, 0.5, 0] }),
  texture: () => Promise.resolve(null),
};

test("the window's lists: the palettes, the scene's first, then a palette's slots with their sheets", async () => {
  const all = await materialList(reader, {}, ["Lagoon"]);
  assert.deepEqual(jsonAt(all, "palettes"), ["Lagoon", "Default"]);
  const lagoon = objectsAt(await materialList(reader, { palette: "Lagoon" }, []), "materials");
  // The types that it does not list come from the usual palette of the game.
  assert.deepEqual(
    lagoon.map((entry) => `${String(entry["slot"])}=${String(entry["material"])}`),
    ["Grass_Type_00=Grass000", "Rock_Type_00=Rock131"],
  );
  const hot = lagoon.find((entry) => entry["material"] === "Rock131");
  assert.equal(hot?.["colour"], "Bright orange");
  assert.equal(hot?.["edible"], true);
  assert.match(String(hot?.["danger"]), /Burns DK/);
  const rocks = objectsAt(await materialList(reader, { palette: "Default", type: "Rock" }, []), "materials");
  assert.deepEqual(rocks.map((entry) => entry["whenDug"]), ["Bright orange (Rock001)", "Cannot be broken"]);
  await assert.rejects(materialList(reader, { palette: "Nowhere" }, []), /no palette Nowhere/);
  await assert.rejects(materialList(reader, { palette: "Default", type: "Lava" }, []), /type must be one of Grass, Rock/);
});

/** A copy of a voxel piece with two materials. The palette of the piece is Default. */
const PIECE = inventedAsset({ key: "piece", element: capturedElement({ list: "VoxelObjList" }) });

function context(scene: readonly string[]): MaterialContext {
  return {
    palettes: PALETTES,
    scene,
    finder: { assetOf: (placement) => (placement.assetKey === "piece" ? PIECE : undefined), ownPaletteOf: () => "Default" },
    pieceSlotsOf: (placement) => (placement.assetKey === "piece" ? ["Grass_Type_00", "Rock_Type_01"] : null),
  };
}

function mod(): ModDocument {
  let document = withPlacement(newSublayer(), newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  document = withPlacement(document, newCustomRain([0, 0, 0]));
  document = withPlacement(document, { assetKey: "piece", label: "Piece", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  document = {
    ...document,
    models: [{ id: "m1", name: "Arch", cellSize: 1, elements: [{ name: "Top", material: "Rock_Type_00", palette: null, triangles: "" }] }],
  };
  return withPlacement(document, { assetKey: modelKey("m1"), label: "Arch", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
}

test("a material chosen as the window's Choose: a Write block, a rain, a piece's slot, a model's element", () => {
  const start = mod();
  const [write = "", rain = "", piece = "", model = ""] = start.placements.slice(-4).map((placement) => placement.id);
  const chosen = withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(["Default"]));
  assert.equal(chosen.material, "Rock131");
  const block = chosen.document.placements.find((placement) => placement.id === write);
  assert.equal(block === undefined ? null : voxelSolidOf(block).material, "Rock_Type_00");
  assert.equal(block?.palette, "Lagoon");
  const rained = withMaterialChosen(start, rain, { palette: "Default", materialSlot: "Grass_Type_00" }, context([])).document;
  const leaves = rained.placements.find((placement) => placement.id === rain);
  assert.deepEqual(leaves === undefined ? null : [customRainOf(leaves).material, customRainOf(leaves).palette], ["Grass_Type_00", "Default"]);
  // A new material can change the palette of the piece. When it is the one of the piece again, nothing is written.
  const slotted = withMaterialChosen(start, piece, { palette: "Lagoon", materialSlot: "Rock_Type_00", pieceSlot: "Grass_Type_00" }, context([])).document;
  const copy = slotted.placements.find((placement) => placement.id === piece);
  assert.deepEqual([copy?.materials, copy?.palette], [{ Grass_Type_00: "Rock_Type_00" }, "Lagoon"]);
  const own = withMaterialChosen(slotted, piece, { palette: "Default", materialSlot: "Rock_Type_01", pieceSlot: "Rock_Type_01" }, context([])).document;
  assert.equal(own.placements.find((placement) => placement.id === piece)?.palette, undefined);
  // The material of an element changes in the model, so all the copies of the model change.
  const modelled = withMaterialChosen(start, model, { palette: "Default", materialSlot: "Grass_Type_00", element: 0 }, context([])).document;
  assert.deepEqual(modelled.models?.[0]?.elements[0]?.material, "Grass_Type_00");
});

test("a palette that lacks the material of another part of the model: the AI reads which part changed", () => {
  const start = mod();
  const parts = ["Top", "Base"].map((name) => ({ name, material: "Rock_Type_01", palette: "Default", triangles: "" }));
  const twoParts = { ...start, models: [{ id: "m1", name: "Arch", cellSize: 1, elements: parts }] };
  const id = start.placements.at(-1)?.id ?? "";
  const { document, warning } = withMaterialChosen(twoParts, id, { palette: "Lagoon", materialSlot: "Rock_Type_00", element: 0 }, context([]));
  assert.match(String(warning), /does not have the material of Base/);
  assert.deepEqual(document.models?.[0]?.elements.map(({ material, palette }) => `${material} of ${palette}`), [
    "Rock_Type_00 of Lagoon",
    "Rock_Type_00 of Lagoon",
  ]);
});

test("the window's refusals, and its warning past the palette limit", () => {
  const start = mod();
  const [write = "", , piece = "", model = ""] = start.placements.slice(-4).map((placement) => placement.id);
  const choose = (id: string, input: JsonObject): MaterialChosen => withMaterialChosen(start, id, input, context([]));
  assert.throws(() => choose(write, { palette: "Nowhere", materialSlot: "Rock_Type_00" }), /one of the game's palettes/);
  assert.throws(() => choose(write, { palette: "Lagoon", materialSlot: "Rock_Type_05" }), /has no slot Rock_Type_05/);
  assert.throws(() => choose(piece, { palette: "Lagoon", materialSlot: "Rock_Type_00", pieceSlot: "Lava_Type_00" }), /Grass_Type_00, Rock_Type_01/);
  assert.throws(() => choose(model, { palette: "Lagoon", materialSlot: "Rock_Type_00", element: 3 }), /0 Top/);
  const tunnel = start.placements[0]?.id ?? "";
  assert.throws(() => choose(tunnel, { palette: "Lagoon", materialSlot: "Rock_Type_00" }), /no material to choose/);
  const dig = {
    ...start,
    placements: start.placements.map((placement) =>
      (placement.id === write ? { ...placement, solid: { ...voxelSolidOf(placement), effect: "dig" as const } } : placement)),
  };
  assert.throws(
    () => withMaterialChosen(dig, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context([])),
    /Choose it with set_block/,
  );
  const full = Array.from({ length: PALETTE_LIMIT }, (_, index) => `Scene${index}`);
  assert.equal(withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(["Lagoon"])).warning, null);
  // The palettes of the map, of the block (Lagoon), and of the copied piece (Default).
  assert.match(
    String(withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(full)).warning),
    new RegExp(`hold ${PALETTE_LIMIT + 2} palettes`),
  );
});
