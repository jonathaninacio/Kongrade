/**
 * The materials of the parts of an imported model.
 *
 * ⚠️ The game reads all the materials of a piece in one palette, and a model is one piece. So the parts of a model all
 * take their material in the same palette. When the user chooses a material of another palette for one part, the whole
 * model changes its palette. The other parts then keep their slot, with the material that it has there.
 */

import type { VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { hasMaterialIn } from "../materials/paletteSlots.ts";
import { type ImportedModelElement, modelsOf, withModel } from "./importedModel.ts";
import type { ModDocument } from "./modDocument.ts";

/** The slot of a new part, and of a part whose slot is missing in the palette of the model. Every palette has it. */
export const USUAL_MODEL_MATERIAL = "Rock_Type_00";

/** A material of the game: a slot, and the palette that has it. */
export interface PaletteMaterial {
  readonly slot: string;
  readonly palette: string;
}

type Parts = readonly ImportedModelElement[];

/** The parts after a choice. `lost` has the names of the parts whose slot is missing in the new palette. */
export interface PartsAfterChoice {
  readonly elements: Parts;
  readonly lost: readonly string[];
}

/** The mod after a choice. */
export interface ModAfterChoice extends Pick<PartsAfterChoice, "lost"> {
  readonly document: ModDocument;
}

/** The palette of a model. Null: no material was chosen in a palette yet. */
export function paletteOfParts(elements: Parts): string | null {
  return elements.find(({ palette }) => palette !== null)?.palette ?? null;
}

export function withPartMaterial(elements: Parts, index: number, { slot, palette }: PaletteMaterial, palettes: VoxelMaterialPresets): PartsAfterChoice {
  const isLost = (part: ImportedModelElement, at: number): boolean => at !== index && !hasMaterialIn(palettes, palette, part.material);
  const slotOf = (part: ImportedModelElement, at: number): string => {
    if (at === index) {
      return slot;
    }
    return isLost(part, at) ? USUAL_MODEL_MATERIAL : part.material;
  };
  return {
    elements: elements.map((part, at) => ({ ...part, material: slotOf(part, at), palette })),
    lost: elements.filter(isLost).map(({ name }) => name),
  };
}

/** The mod with the material of one part of a model changed. All the copies of the model change with it. */
export function withModelPartMaterial(
  document: ModDocument,
  id: string,
  index: number,
  choice: PaletteMaterial,
  palettes: VoxelMaterialPresets,
): ModAfterChoice {
  const model = modelsOf(document).find((candidate) => candidate.id === id);
  if (model === undefined) {
    return { document, lost: [] };
  }
  const { elements, lost } = withPartMaterial(model.elements, index, choice, palettes);
  return { document: withModel(document, { ...model, elements }).document, lost };
}
