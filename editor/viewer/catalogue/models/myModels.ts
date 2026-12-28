/**
 * The 3D models that the user keeps in the catalogue ("My models"). The Voxelize page makes them.
 *
 * A model has two states. As a draft, its size, its voxels and its parts can change. As voxels, Create can place it.
 * "Voxelize again" makes a draft from the voxels: the voxels stay until the draft becomes the new ones.
 *
 * The models are of the user, and not of a mod. A mod has its own copy of each model that it uses (`modelsInMod.ts`).
 */

import { withItemAt } from "../../../../core/lists.ts";
import type { VoxelMaterialPresets } from "../../../../core/voxel/materials/materialTypes.ts";
import type { FileFrame, ImportedModel, ImportedModelElement } from "../../document/importedModel.ts";
import { type PaletteMaterial, type PartsAfterChoice, withPartMaterial } from "../../document/modelMaterials.ts";
import { filesOfParts, placedParts } from "../../document/modelShape.ts";
import { decodeTriangles, encodeTriangles } from "../../document/modelTriangles.ts";

export interface MyModels {
  /** The models that are voxels. */
  readonly models: readonly ImportedModel[];
  /** The models that are not voxels yet, and those that the user is changing. */
  readonly drafts: readonly ModelDraft[];
}

export type ModelDraft = Pick<ImportedModel, "id" | "name" | "cellSize"> & Pick<FileFrame, "turns" | "scale"> & {
  /** Here the triangles have the numbers of the files. `turns` and `scale` make metres of them. */
  readonly elements: readonly ImportedModelElement[];
};

/** A model of the Voxelize page. `voxels` null: it was never made of voxels. `draft` null: it is only voxels. */
export type WorkedModel =
  | { readonly id: string; readonly draft: ModelDraft; readonly voxels: ImportedModel | null }
  | { readonly id: string; readonly draft: null; readonly voxels: ImportedModel };

export const NO_MODELS: MyModels = { models: [], drafts: [] };

/** The frame of triangles that are already in metres, such as the ones of a model of an older session. */
export const METRES: FileFrame = { turns: 0, scale: 1, shift: [0, 0, 0] };

/** All the models of the page: those that are voxels, then those that never were. */
export function workedModels({ models, drafts }: MyModels): WorkedModel[] {
  const isVoxels = (draft: ModelDraft): boolean => models.some(({ id }) => id === draft.id);
  return [
    ...models.map((voxels): WorkedModel => {
      const draft = drafts.find(({ id }) => id === voxels.id);
      return draft === undefined ? { id: voxels.id, draft: null, voxels } : { id: voxels.id, draft, voxels };
    }),
    ...drafts.filter((draft) => !isVoxels(draft)).map((draft): WorkedModel => ({ id: draft.id, draft, voxels: null })),
  ];
}

export function workedModel(mine: MyModels, id: string | null): WorkedModel | null {
  return workedModels(mine).find((model) => model.id === id) ?? null;
}

export function withNewDraft(mine: MyModels, draft: ModelDraft): MyModels {
  return { ...mine, drafts: [...mine.drafts, draft] };
}

export function withDraftChanged(mine: MyModels, id: string, changes: Partial<Omit<ModelDraft, "id">>): MyModels {
  return { ...mine, drafts: mine.drafts.map((draft) => (draft.id === id ? { ...draft, ...changes } : draft)) };
}

/** The draft becomes voxels, or the new voxels of its model. */
export function withVoxelsMade(mine: MyModels, id: string): MyModels {
  const draft = mine.drafts.find((candidate) => candidate.id === id);
  return draft === undefined ? mine : withVoxels(withoutDraft(mine, id), modelOfDraft(draft));
}

/** The list with a model that is voxels. It takes the place of the one that has this id. */
export function withVoxels(mine: MyModels, model: ImportedModel): MyModels {
  const index = mine.models.findIndex(({ id }) => id === model.id);
  return { ...mine, models: index < 0 ? [...mine.models, model] : withItemAt(mine.models, index, model) };
}

/** The model can be changed again. Its voxels stay until the draft becomes the new ones. */
export function withDraftAgain(mine: MyModels, id: string): MyModels {
  const model = mine.models.find((candidate) => candidate.id === id);
  return model === undefined ? mine : { ...mine, drafts: [...withoutDraft(mine, id).drafts, draftOfModel(model)] };
}

export function withoutDraft(mine: MyModels, id: string): MyModels {
  return { ...mine, drafts: mine.drafts.filter((draft) => draft.id !== id) };
}

export function withoutWorkedModel({ models, drafts }: MyModels, id: string): MyModels {
  return { models: models.filter((model) => model.id !== id), drafts: drafts.filter((draft) => draft.id !== id) };
}

/** The draft and the voxels have the same name. */
export function withWorkedModelRenamed({ models, drafts }: MyModels, id: string, name: string): MyModels {
  const renamed = <Model extends ImportedModel | ModelDraft>(model: Model): Model => (model.id === id ? { ...model, name } : model);
  return { models: models.map(renamed), drafts: drafts.map(renamed) };
}

/** The models after a choice of material. `lost` has the names of the parts whose slot is missing in the new palette. */
export interface ModelsAfterChoice extends Pick<PartsAfterChoice, "lost"> {
  readonly mine: MyModels;
}

/** The models with the material of one part changed. While a model has a draft, only its draft changes. */
export function withWorkedPartMaterial(
  mine: MyModels,
  { id, draft, voxels }: WorkedModel,
  index: number,
  choice: PaletteMaterial,
  palettes: VoxelMaterialPresets,
): ModelsAfterChoice {
  const { elements, lost } = withPartMaterial((draft ?? voxels).elements, index, choice, palettes);
  return { mine: draft === null ? withVoxels(mine, { ...voxels, elements }) : withDraftChanged(mine, id, { elements }), lost };
}

function modelOfDraft({ turns, scale, elements, ...draft }: ModelDraft): ImportedModel {
  const { parts, shift } = placedParts(trianglesOf(elements), { turns, scale });
  return { ...draft, elements: withTriangles(elements, parts), frame: { turns, scale, shift } };
}

function draftOfModel({ frame = METRES, elements, ...model }: ImportedModel): ModelDraft {
  return { ...model, turns: frame.turns, scale: frame.scale, elements: withTriangles(elements, filesOfParts(trianglesOf(elements), frame)) };
}

function trianglesOf(elements: readonly ImportedModelElement[]): Float32Array[] {
  return elements.map(({ triangles }) => decodeTriangles(triangles));
}

function withTriangles(elements: readonly ImportedModelElement[], parts: readonly Float32Array[]): ImportedModelElement[] {
  return elements.map((element, index) => ({ ...element, triangles: encodeTriangles(parts[index] ?? new Float32Array()) }));
}
