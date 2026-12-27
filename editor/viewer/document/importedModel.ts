/**
 * The 3D models that the user imports. The export makes a piece of ground from each of them, and a copy of a model
 * places its piece.
 */

import { withItemAt } from "../../../core/lists.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { freeId, withEachPlacement } from "./placementList.ts";

export type ImportedModel = {
  readonly id: string;
  readonly name: string;
  /** The size of the cells of the piece, in metres (`PIECE_CELL_SIZES`). */
  readonly cellSize: number;
  readonly elements: readonly ImportedModelElement[];
};

/** A part of a model. It comes from one file, and has one material. */
export type ImportedModelElement = {
  readonly name: string;
  /** A material slot, such as "Rock_Type_00". The palette of the map says what it looks like. */
  readonly material: string;
  /** The palette where the user chose the material. It only gives the name of the material. */
  readonly palette: string | null;
  /** In metres, from the middle of the bottom of the model (`modelTriangles.ts`). */
  readonly triangles: string;
};

/** The key of the copies of a model: "model:m1". */
const MODEL_KEY_PREFIX = "model:";
/** The size of the cells of a new model, in metres. Most of the pieces on the maps of the game have it. */
export const MODEL_CELL_SIZE_ADVISED = 1;
/** The most parts that a model can have. A patch has the same limit. */
export const MODEL_ELEMENTS_MAX = 64;
export const MODEL_NAME_MAX = 60;

export function modelsOf({ models = [] }: ModDocument): readonly ImportedModel[] {
  return models;
}

export function modelKey(id: string): string {
  return `${MODEL_KEY_PREFIX}${id}`;
}

export function isModelPlacement({ assetKey }: Pick<ModPlacement, "assetKey">): boolean {
  return assetKey.startsWith(MODEL_KEY_PREFIX);
}

/** The id of the model that an element is a copy of. Undefined when it is something else. */
export function modelIdOf({ assetKey }: Pick<ModPlacement, "assetKey">): string | undefined {
  return assetKey.startsWith(MODEL_KEY_PREFIX) ? assetKey.slice(MODEL_KEY_PREFIX.length) : undefined;
}

/** The model that an element is a copy of. Null when it is something else. */
export function modelOfPlacement(document: ModDocument, { assetKey }: Pick<ModPlacement, "assetKey">): ImportedModel | null {
  return modelsOf(document).find(({ id }) => modelKey(id) === assetKey) ?? null;
}

/** The model with the materials that a Write block gives to its parts. Without any, it is the same object. */
export function modelWithPartMaterials(model: ImportedModel, partMaterials: readonly (string | null)[] = []): ImportedModel {
  const materialOf = ({ material }: ImportedModelElement, index: number): string => partMaterials[index] ?? material;
  return model.elements.every((element, index) => materialOf(element, index) === element.material)
    ? model
    : { ...model, elements: model.elements.map((element, index) => ({ ...element, material: materialOf(element, index) })) };
}

/**
 * The mod with a new model, or with another version of the model that has this id. The copies that the user did not
 * name get the new name of the model.
 */
export function withModel(
  document: ModDocument,
  model: Omit<ImportedModel, "id"> & { readonly id?: string },
): { readonly document: ModDocument; readonly id: string } {
  const models = modelsOf(document);
  const { id = freeId("m", models) } = model;
  const made: ImportedModel = { ...model, id };
  const index = models.findIndex((candidate) => candidate.id === id);
  const oldName = models[index]?.name;
  const renamed = withEachPlacement(document, (placement) =>
    placement.assetKey === modelKey(id) && placement.label === oldName ? { ...placement, label: made.name } : placement,
  );
  return { id, document: { ...renamed, models: index < 0 ? [...models, made] : withItemAt(models, index, made) } };
}

/** The mod without a model and its copies. A block that had the shape of the model becomes a cube. */
export function withoutModel(document: ModDocument, id: string): ModDocument {
  const kept: ModDocument = {
    ...document,
    models: modelsOf(document).filter((model) => model.id !== id),
    placements: document.placements.filter(({ assetKey }) => assetKey !== modelKey(id)),
  };
  return withEachPlacement(kept, (placement) =>
    (placement.solid?.model === id ? { ...placement, solid: { ...placement.solid, form: "cube", model: undefined } } : placement));
}
