/**
 * The materials of a Write block. A block with the shape of a model can have several of them, one for each part of the
 * model.
 */

import { type VoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import { type ImportedModel, modelWithPartMaterials } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";

/**
 * The model that gives its shape to a block. Undefined when the block has another shape, or when the mod does not have
 * the model any more.
 */
export function modelOfSolid({ form, model: id }: VoxelSolid, models: readonly ImportedModel[]): ImportedModel | undefined {
  return form === "model" ? models.find((model) => model.id === id) : undefined;
}

export function materialsOf(solid: VoxelSolid, models: readonly ImportedModel[]): string[] {
  const model = modelOfSolid(solid, models);
  if (model === undefined) {
    return solid.form === "model" ? [] : [solid.material];
  }
  return [...new Set(modelWithPartMaterials(model, solid.partMaterials).elements.map(({ material }) => material))];
}

/** Null when the block has several materials, or none. */
export function onlyMaterialOf(block: Pick<ModPlacement, "solid">, models: readonly ImportedModel[]): string | null {
  const [material, ...others] = materialsOf(voxelSolidOf(block), models);
  return material === undefined || others.length > 0 ? null : material;
}
