/**
 * Gives a material to an element for the AI, as the window of the materials does.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, ownFieldsOf, readText } from "../../../core/formats/jsonReaders.ts";
import { isOneOf } from "../../../core/lists.ts";
import { PALETTE_LIMIT, type VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { customRainOf, isCustomRain, withCustomRain } from "../blocks/customRain.ts";
import { isVoxelSolid, type VoxelSolid, voxelSolidOf, withVoxelSolid } from "../blocks/voxelSolid.ts";
import { type ImportedModel, isModelPlacement, modelOfPlacement, modelsOf } from "../document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { withModelPartMaterial } from "../document/modelMaterials.ts";
import { withPlacementMaterialChoice } from "../document/placementSettings.ts";
import { materialOfSlot } from "../materials/paletteSlots.ts";
import { type PaletteFinder, scenePaletteCount } from "../materials/scenePalettes.ts";
import { elementOf } from "./elements.ts";

export interface MaterialContext {
  readonly palettes: VoxelMaterialPresets;
  /** The palettes that the map of the mod already uses. */
  readonly scene: readonly string[];
  readonly finder: PaletteFinder;
  /** The slots of the voxel piece that an element is a copy of. Null: it is not a copy of one. */
  readonly pieceSlotsOf: (placement: ModPlacement) => readonly string[] | null;
}

export interface MaterialChosen {
  readonly document: ModDocument;
  /** What took the material, in words. */
  readonly changed: string;
  readonly material: string;
  /**
   * Not null when the scene of the mod would hold too many palettes, or when other parts of a model lost their material.
   */
  readonly warning: string | null;
}

/** A slot of a palette. */
interface MaterialChoice {
  readonly palette: string;
  readonly slot: string;
}

/** What a change of material gives. `palettes`: how many palettes the scene of the mod would hold. */
interface MaterialChange {
  readonly document: ModDocument;
  readonly changed: string;
  readonly palettes: number;
  /** The parts of a model that the new palette has no material for. */
  readonly lost?: readonly string[];
}

/**
 * The AI gives `palette` and `materialSlot`. For a copied piece, it also gives `pieceSlot`: the slot of the piece that
 * changes. For an imported model, it gives `element`: the number of the part of the model.
 */
export function withMaterialChosen(document: ModDocument, id: JsonValue | undefined, given: JsonObject, context: MaterialContext): MaterialChosen {
  const placement = elementOf(document, id);
  const fields = ownFieldsOf(given);
  const choice: MaterialChoice = { palette: fields.read("palette", readPaletteIn(context.palettes)), slot: fields.read("materialSlot", readText) };
  const material = materialOfSlot(context.palettes, choice.palette, choice.slot);
  if (material === null) {
    throw new Error(`The palette ${choice.palette} has no slot ${choice.slot}: see list_materials with the palette.`);
  }
  const { document: changed, changed: name, palettes, lost = [] } = changeOf(placement)(document, placement, choice, fields, context);
  return { document: changed, changed: name, material, warning: paletteWarning(palettes) ?? lostWarning(lost) };
}

function readPaletteIn(palettes: VoxelMaterialPresets) {
  return (value: JsonValue | undefined): string => {
    if (!isOneOf(Object.keys(palettes), value)) {
      throw new Error("palette must be one of the game's palettes: see list_materials.");
    }
    return value;
  };
}

/** The game stops while it loads a scene with too many palettes. */
function paletteWarning(count: number): string | null {
  return count > PALETTE_LIMIT
    ? `With this palette, the scene would hold ${count} palettes: the game crashes at loading past ${PALETTE_LIMIT}, and the patcher refuses it.`
    : null;
}

/** All the parts of a model take their material in one palette. */
function lostWarning(lost: readonly string[]): string | null {
  return lost.length === 0 ? null : `All the elements of a model use one palette. This one does not have the material of ${lost.join(", ")}. Plain rock was chosen instead.`;
}

type ChangeMaterial = (document: ModDocument, placement: ModPlacement, choice: MaterialChoice, given: JsonFields, context: MaterialContext) => MaterialChange;

function changeOf(placement: ModPlacement): ChangeMaterial {
  if (isVoxelSolid(placement)) {
    return withBlockMaterial;
  }
  if (isCustomRain(placement)) {
    return withRainMaterial;
  }
  return isModelPlacement(placement) ? withModelMaterial : withPieceMaterial;
}

function withBlockMaterial(
  document: ModDocument,
  placement: ModPlacement,
  { palette, slot }: MaterialChoice,
  given: JsonFields,
  { scene, finder }: MaterialContext,
): MaterialChange {
  const solid = voxelSolidOf(placement);
  refuseWithoutMaterial(solid);
  const palettes = scenePaletteCount(document, scene, placement.id, palette, finder);
  if (solid.form !== "model") {
    return { document: withVoxelSolid(document, placement.id, { ...solid, material: slot }, palette), changed: placement.id, palettes };
  }
  // The parts of the model take this material in this block only.
  const model = modelsOf(document).find((candidate) => candidate.id === solid.model);
  if (model === undefined) {
    throw new Error("The model this block takes the form of is not in the mod.");
  }
  const chosen = given.read("element", readPartOf(model));
  const partMaterials = model.elements.map((_, index) => (index === chosen ? slot : (solid.partMaterials?.[index] ?? null)));
  return { document: withVoxelSolid(document, placement.id, { ...solid, partMaterials }, palette), changed: `${placement.id}, element ${chosen}`, palettes };
}

function refuseWithoutMaterial({ effect }: VoxelSolid): void {
  if (effect === "dig") {
    throw new Error("The material of a Dig block is the one that it takes away. Choose it with set_block, in material.");
  }
  if (effect === "erase") {
    throw new Error("An Erase block has no material: it takes every material away.");
  }
}

/** Reads the number of a part of a model, from 0. */
function readPartOf({ elements }: ImportedModel) {
  return (value: JsonValue | undefined, where: string): number => {
    if (typeof value !== "number" || elements[value] === undefined) {
      const names = elements.map(({ name }, index) => `${index} ${name}`).join(", ");
      throw new Error(`${where} must be the number of one of the model's elements, 0 to ${elements.length - 1}: ${names}.`);
    }
    return value;
  };
}

/** The material that the rain leaves on the ground. It adds no palette to the scene: the pieces keep theirs. */
function withRainMaterial(
  document: ModDocument,
  placement: ModPlacement,
  { palette, slot }: MaterialChoice,
  _: JsonFields,
  { scene, finder }: MaterialContext,
): MaterialChange {
  const rain = customRainOf(placement);
  const palettes = scenePaletteCount(document, scene, placement.id, rain.palette ?? scene[0] ?? "", finder);
  return { document: withCustomRain(document, placement.id, { ...rain, material: slot, palette }), changed: placement.id, palettes };
}

/**
 * Changes a part of an imported model, so all the copies of the model change. The other parts take the new palette too.
 * It adds no palette to the scene.
 */
function withModelMaterial(
  document: ModDocument,
  placement: ModPlacement,
  { palette, slot }: MaterialChoice,
  given: JsonFields,
  { scene, palettes }: MaterialContext,
): MaterialChange {
  const model = modelOfPlacement(document, placement);
  if (model === null) {
    throw new Error("The model this copy places is not in the mod.");
  }
  const chosen = given.read("element", readPartOf(model));
  const { document: changed, lost } = withModelPartMaterial(document, model.id, chosen, { slot, palette }, palettes);
  return { document: changed, changed: `${model.name}, element ${chosen}`, palettes: scene.length, lost };
}

/**
 * Changes one slot of a copied piece. The piece has one palette for all its slots, so the others take the new palette
 * too.
 */
function withPieceMaterial(
  document: ModDocument,
  placement: ModPlacement,
  { palette, slot }: MaterialChoice,
  given: JsonFields,
  { scene, finder, pieceSlotsOf }: MaterialContext,
): MaterialChange {
  const slots = pieceSlotsOf(placement);
  const asset = finder.assetOf(placement);
  if (slots === null || asset === undefined) {
    throw new Error(
      "This element has no material to choose. Only Write blocks, custom rains, copies of voxel pieces and copies of 3D models made in Voxelize have one.",
    );
  }
  const changed = given.read("pieceSlot", (value) => {
    if (!isOneOf(slots, value)) {
      throw new Error(`pieceSlot must be one of the piece's slots: ${slots.length === 0 ? "none is read yet" : slots.join(", ")}.`);
    }
    return value;
  });
  const isOwnPalette = palette === finder.ownPaletteOf(asset, asset.element);
  return {
    document: withPlacementMaterialChoice(document, placement.id, changed, slot, isOwnPalette ? null : palette),
    changed: placement.id,
    palettes: scenePaletteCount(document, scene, placement.id, palette, finder),
  };
}
