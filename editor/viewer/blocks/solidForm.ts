/**
 * The form of a Write, Erase or Dig block: a simple shape, or the shape of an imported model.
 */

import type { SolidForm } from "../../../core/voxel/solids/solidTypes.ts";
import { type ImportedModel, withModelOnce } from "../document/importedModel.ts";
import type { ModDocument } from "../document/modDocument.ts";
import { withPlacementTransformed } from "../document/movePlacements.ts";
import { placementWithId } from "../document/placementList.ts";
import { voxelSolidOf, withVoxelSolid } from "./voxelSolid.ts";

export function withSimpleForm(document: ModDocument, id: string, form: Exclude<SolidForm, "model">): ModDocument {
  const solid = voxelSolidOf(placementWithId(document, id) ?? {});
  return withVoxelSolid(document, id, { ...solid, form, model: undefined, partMaterials: undefined });
}

/**
 * The mod with a block that has the shape of a model. The mod gets its own copy of the model. A block that had a simple
 * shape takes the size of the model.
 */
export function withModelForm(document: ModDocument, id: string, model: ImportedModel): ModDocument {
  const { document: withCopy, id: modelId } = withModelOnce(document, model);
  const solid = voxelSolidOf(placementWithId(document, id) ?? {});
  const changed = withVoxelSolid(withCopy, id, { ...solid, form: "model", model: modelId });
  return solid.form === "model" ? changed : withPlacementTransformed(changed, id, { scale: [1, 1, 1] });
}
