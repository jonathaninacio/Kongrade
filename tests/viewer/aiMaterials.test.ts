/**
 * The materials for the AI (editor/viewer/aiMaterials.ts): the material window's lists with its sheet in words, and a
 * material chosen where the window lets the user choose one, with its refusals and its warning. Without the game: two
 * small palettes; the real game is tried in tests/game/realAiMaterials.test.ts.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { materialList, withMaterialChosen, type MaterialContext, type MaterialReader } from "../../editor/viewer/aiMaterials.ts";
import type { CatalogueAsset } from "../../editor/viewer/assetCatalogue.ts";
import {
  customRainOf,
  modelKey,
  newCustomRain,
  newSublayer,
  newVoxelSolid,
  voxelSolidOf,
  withPlacement,
  type ModDocument,
} from "../../editor/viewer/modDocument.ts";
import { PALETTE_LIMIT, type VoxelMaterialLook, type VoxelMaterialPresets, type VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";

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
  // An orange without texture: its average colour.
  look: (material) => Promise.resolve({ material, texture: null, average: [1, 0.5, 0], tint: null } as unknown as VoxelMaterialLook),
  texture: () => Promise.resolve(null),
};

interface Listed {
  readonly palettes?: readonly string[];
  readonly materials?: readonly Readonly<Record<string, unknown>>[];
}

test("the window's lists: the palettes, the scene's first, then a palette's slots with their sheets", async () => {
  const all = (await materialList(reader, undefined, undefined, ["Lagoon"])) as Listed;
  assert.deepEqual(all.palettes, ["Lagoon", "Default"]);
  const lagoon = (await materialList(reader, "Lagoon", undefined, [])) as Listed;
  // The types it does not list come from the game's default preset.
  assert.deepEqual(
    lagoon.materials?.map((entry) => `${String(entry["slot"])}=${String(entry["material"])}`),
    ["Grass_Type_00=Grass000", "Rock_Type_00=Rock131"],
  );
  const hot = lagoon.materials?.find((entry) => entry["material"] === "Rock131");
  assert.equal(hot?.["colour"], "Bright orange");
  assert.equal(hot?.["edible"], true);
  assert.match(String(hot?.["danger"]), /Burns DK/);
  const rocks = (await materialList(reader, "Default", "Rock", [])) as Listed;
  assert.deepEqual(rocks.materials?.map((entry) => entry["whenDug"]), ["Bright orange (Rock001)", "Cannot be broken"]);
  await assert.rejects(materialList(reader, "Nowhere", undefined, []), /no palette Nowhere/);
  await assert.rejects(materialList(reader, "Default", "Lava", []), /type must be one of Grass, Rock/);
});

/** A copy of a voxel piece whose own palette is Default, with two slots. */
const PIECE: CatalogueAsset = { key: "piece", stage: "RaceLevelStage", scenario: 1, element: { list: "VoxelObjList" }, parts: [] } as unknown as CatalogueAsset;

function context(scene: readonly string[]): MaterialContext {
  return {
    palettes: PALETTES,
    scene,
    pieceSlots: (placement) => (placement.assetKey === "piece" ? ["Grass_Type_00", "Rock_Type_01"] : null),
    assetOf: (placement) => (placement.assetKey === "piece" ? PIECE : undefined),
    ownPaletteOf: () => "Default",
  };
}

function mod(): ModDocument {
  let document = withPlacement(newSublayer(), newVoxelSolid([0, 0, 0], { form: "cube", effect: "write" }));
  document = withPlacement(document, newCustomRain([0, 0, 0]));
  document = withPlacement(document, { assetKey: "piece", label: "Piece", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
  document = { ...document, models: [{ id: "m1", name: "Arch", cellSize: 1, elements: [{ name: "Top", material: "Rock_Type_00", palette: null, triangles: "" }] }] };
  return withPlacement(document, { assetKey: modelKey("m1"), label: "Arch", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
}

test("a material chosen as the window's Choose: a Write block, a rain, a piece's slot, a model's element", () => {
  const start = mod();
  const [write, rain, piece, model] = start.placements.slice(-4).map((placement) => placement.id) as [string, string, string, string];
  const chosen = withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(["Default"]));
  assert.equal(chosen.material, "Rock131");
  const block = chosen.document.placements.find((placement) => placement.id === write);
  assert.equal(block === undefined ? null : voxelSolidOf(block).material, "Rock_Type_00");
  assert.equal(block?.palette, "Lagoon");
  const rained = withMaterialChosen(start, rain, { palette: "Default", materialSlot: "Grass_Type_00" }, context([])).document;
  const leaves = rained.placements.find((placement) => placement.id === rain);
  assert.deepEqual(leaves === undefined ? null : [customRainOf(leaves).material, customRainOf(leaves).palette], ["Grass_Type_00", "Default"]);
  // A piece's slot: its palette changes with it, back to none when it is the piece's own.
  const slotted = withMaterialChosen(start, piece, { palette: "Lagoon", materialSlot: "Rock_Type_00", pieceSlot: "Grass_Type_00" }, context([])).document;
  const copy = slotted.placements.find((placement) => placement.id === piece);
  assert.deepEqual([copy?.materials, copy?.palette], [{ Grass_Type_00: "Rock_Type_00" }, "Lagoon"]);
  const own = withMaterialChosen(slotted, piece, { palette: "Default", materialSlot: "Rock_Type_01", pieceSlot: "Rock_Type_01" }, context([])).document;
  assert.equal(own.placements.find((placement) => placement.id === piece)?.palette, undefined);
  // A model's element: the model changes, so every copy of it.
  const modelled = withMaterialChosen(start, model, { palette: "Default", materialSlot: "Grass_Type_00", element: 0 }, context([])).document;
  assert.deepEqual(modelled.models?.[0]?.elements[0]?.material, "Grass_Type_00");
});

test("the window's refusals, and its warning past the palette limit", () => {
  const start = mod();
  const [write, , piece, model] = start.placements.slice(-4).map((placement) => placement.id) as [string, string, string, string];
  const choose = (id: string, input: Readonly<Record<string, unknown>>): unknown => withMaterialChosen(start, id, input, context([]));
  assert.throws(() => choose(write, { palette: "Nowhere", materialSlot: "Rock_Type_00" }), /one of the game's palettes/);
  assert.throws(() => choose(write, { palette: "Lagoon", materialSlot: "Rock_Type_05" }), /has no slot Rock_Type_05/);
  assert.throws(() => choose(piece, { palette: "Lagoon", materialSlot: "Rock_Type_00", pieceSlot: "Lava_Type_00" }), /Grass_Type_00, Rock_Type_01/);
  assert.throws(() => choose(model, { palette: "Lagoon", materialSlot: "Rock_Type_00", element: 3 }), /0 Top/);
  const tunnel = start.placements[0]?.id ?? "";
  assert.throws(() => choose(tunnel, { palette: "Lagoon", materialSlot: "Rock_Type_00" }), /no material to choose/);
  const dig = { ...start, placements: start.placements.map((placement) => (placement.id === write ? { ...placement, solid: { ...voxelSolidOf(placement), effect: "dig" as const } } : placement)) };
  assert.throws(() => withMaterialChosen(dig, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context([])), /Dig block takes away one of the mod's Write blocks' materials: choose it with set_block/);
  const full = Array.from({ length: PALETTE_LIMIT }, (_, index) => `Scene${index}`);
  assert.equal(withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(["Lagoon"])).warning, null);
  // The scene's, the block's Lagoon and the copied piece's own Default.
  assert.match(String(withMaterialChosen(start, write, { palette: "Lagoon", materialSlot: "Rock_Type_00" }, context(full)).warning), new RegExp(`hold ${PALETTE_LIMIT + 2} palettes`));
});
