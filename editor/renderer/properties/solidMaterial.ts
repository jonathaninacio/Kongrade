/**
 * The material of a Write block, and the one that a Dig block takes away.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { isVoxelSolid, type VoxelSolid, voxelSolidOf, withVoxelSolid } from "../../viewer/blocks/voxelSolid.ts";
import { type ImportedModel, modelsOf, modelWithPartMaterials } from "../../viewer/document/importedModel.ts";
import type { ModDocument, ModPlacement } from "../../viewer/document/modDocument.ts";
import { modPiecePalette, paletteCountWith } from "../create/modPalettes.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { cellSizeChoice } from "./cellSize.ts";
import { changeSolid } from "./changeSolid.ts";
import { controlLine, controlLines, mutedText } from "./controls.ts";
import { chooseMaterial, materialButton, materialCell, materialRow } from "./materialButton.ts";
import { materialList } from "./materialList.ts";
import { rainChoice } from "./rainChoice.ts";

export function materialSection(placement: ModPlacement, solid: VoxelSolid): HTMLElement[] {
  const words = text.solid;
  if (solid.effect === "dig") {
    return [dugMaterialLines(placement, solid)];
  }
  if (solid.effect === "erase") {
    return [mutedText(words.cutNote)];
  }
  const material = solid.form === "model" ? partMaterialLines(placement, solid) : blockMaterialLines(placement, solid);
  return [makeElement("h3", words.material), material, ...cellSizeChoice(placement), rainChoice(placement)];
}

function blockMaterialLines(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const shown = { slot: solid.material, palette: placement.palette ?? modPiecePalette() };
  const material = materialButton(shown, () => void chooseBlockMaterial(placement.id));
  return controlLines(controlLine(text.solid.material, text.solid.materialHelp, materialCell(material)), material.facts);
}

/** The block that has this Id, or null when it is no longer there. */
function blockIn(mod: ModDocument, id: string): ModPlacement | null {
  return mod.placements.find((placement) => placement.id === id && isVoxelSolid(placement)) ?? null;
}

function chooseBlockMaterial(id: string): Promise<void> {
  return chooseMaterial((mod, scenePalettes) => {
    const block = blockIn(mod, id);
    if (block === null) {
      return null;
    }
    const solid = voxelSolidOf(block);
    return {
      slot: solid.material,
      chosenSlot: solid.material,
      palette: block.palette ?? modPiecePalette(),
      paletteCountWith: (palette) => paletteCountWith(mod, scenePalettes, id, palette),
      withChoice: ({ slot, palette }) => withVoxelSolid(mod, id, { ...solid, material: slot }, palette),
    };
  });
}

// ---------- A block that takes its form from an imported model ----------

/**
 * One material for each part of the model. A part keeps the material of the model until another one is chosen for this
 * block. The last button gives back all the materials of the model.
 */
function partMaterialLines(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const box = makeElement("div");
  const model = modState.modDocument === null ? null : modelOfBlock(modState.modDocument, solid);
  if (model === null) {
    box.append(mutedText(text.voxelizePage.missingModel));
    return box;
  }
  const own = solid.partMaterials ?? [];
  const taken = modelWithPartMaterials(model, own);
  const palette = placement.palette ?? modPiecePalette();
  box.append(mutedText(words.partMaterialsHelp));
  taken.elements.forEach(({ name, material }, index) => {
    const isModels = (own[index] ?? null) === null || own[index] === model.elements[index]?.material;
    const shown = { slot: material, palette, ...(isModels ? { note: words.modelsOwn } : {}) };
    box.append(...materialRow(name, "", shown, () => void choosePartMaterial(placement.id, index)));
  });
  if (taken !== model) {
    const reset = makeElement("button", words.useModelMaterials);
    reset.addEventListener("click", () => changeSolid(placement, { partMaterials: undefined }));
    box.append(reset);
  }
  return box;
}

function modelOfBlock(mod: ModDocument, solid: VoxelSolid): ImportedModel | null {
  return modelsOf(mod).find((model) => model.id === solid.model) ?? null;
}

function choosePartMaterial(id: string, index: number): Promise<void> {
  return chooseMaterial((mod, scenePalettes) => {
    const block = blockIn(mod, id);
    const model = block === null ? null : modelOfBlock(mod, voxelSolidOf(block));
    if (block === null || model === null) {
      return null;
    }
    const solid = voxelSolidOf(block);
    const part = modelWithPartMaterials(model, solid.partMaterials).elements[index];
    if (part === undefined) {
      return null;
    }
    const withPart = (material: string): VoxelSolid => ({
      ...solid,
      partMaterials: model.elements.map((_, at) => (at === index ? material : (solid.partMaterials?.[at] ?? null))),
    });
    return {
      slot: part.material,
      chosenSlot: part.material,
      palette: block.palette ?? modPiecePalette(),
      paletteCountWith: (palette) => paletteCountWith(mod, scenePalettes, id, palette),
      withChoice: ({ slot, palette }) => withVoxelSolid(mod, id, withPart(slot), palette),
    };
  });
}

// ---------- A Dig block ----------

/** A Dig block only digs the Write blocks of the mod, so its list holds only their materials. */
function dugMaterialLines(placement: ModPlacement, solid: VoxelSolid): HTMLElement {
  const words = text.solid;
  const list = materialList(writtenMaterials(solid.material), solid.material, (material) => changeSolid(placement, { material }));
  return controlLines(controlLine(words.takesAway, words.takesAwayHelp, list.element), list.facts);
}

/**
 * The materials of the Write blocks of the mod, each with its palette. `dug` is always there, even when no block has
 * it.
 */
function writtenMaterials(dug: string): ReadonlyMap<string, string | null> {
  const palettes = new Map<string, string | null>();
  for (const block of modState.modDocument?.placements ?? []) {
    const { effect, material } = voxelSolidOf(block);
    if (isVoxelSolid(block) && effect === "write" && !palettes.has(material)) {
      palettes.set(material, block.palette ?? modPiecePalette());
    }
  }
  if (!palettes.has(dug)) {
    palettes.set(dug, null);
  }
  return palettes;
}
