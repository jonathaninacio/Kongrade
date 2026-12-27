/**
 * The 3D models that a mod uses. The export makes a piece of ground from each of them, and a copy of a model places its
 * piece.
 */

import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { withItemAt } from "../../../core/lists.ts";
import type { ModDocument, ModPlacement } from "./modDocument.ts";
import { freeId, withEachPlacement } from "./placementList.ts";

export type ImportedModel = {
  readonly id: string;
  readonly name: string;
  /** The size of the cells of the piece, in metres (`PIECE_CELL_SIZES`). */
  readonly cellSize: number;
  readonly elements: readonly ImportedModelElement[];
  /** How its files became metres. Undefined: the model comes from an older session, that did not keep it. */
  readonly frame?: FileFrame | undefined;
  /**
   * The model of the user's catalogue that this one is a copy of (`catalogue/models/modelsInMod.ts`). Undefined: only
   * the mod has it.
   */
  readonly catalogueId?: string | undefined;
};

/**
 * How the numbers of the files of a model become metres. A file does not say its unit, nor which way is up. A file that
 * is added later goes through the same steps, so it takes its place beside the others.
 */
export type FileFrame = {
  /** First, quarter turns around the X axis, from 0 to 3 (`modelShape.ts`). */
  readonly turns: number;
  /** Then, how many metres one unit of the files is. */
  readonly scale: number;
  /** Last, what is taken away, in metres: the middle of the bottom of the model goes to the origin. */
  readonly shift: Vector3;
};

/** A part of a model. It comes from one file, and has one material. */
export type ImportedModelElement = {
  readonly name: string;
  /** A material slot, such as "Rock_Type_00". The palette of the map says what it looks like. */
  readonly material: string;
  /**
   * The palette where the user chose the material. All the parts of a model have the same one (`modelMaterials.ts`). The
   * sessions made before this rule can have several: the first one then counts.
   */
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
  model: Omit<ImportedModel, "id"> & { readonly id?: string | undefined },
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

/** The mod with the model, unless the mod has the same model already. `id` is the one that the model has in the mod. */
export function withModelOnce(document: ModDocument, model: ImportedModel): { readonly document: ModDocument; readonly id: string } {
  const same = modelsOf(document).find((candidate) => isSameModel(candidate, model));
  return same === undefined ? withModel(document, { ...model, id: undefined }) : { document, id: same.id };
}

/** Whether two models only differ by their id. */
function isSameModel(first: ImportedModel, second: ImportedModel): boolean {
  return (
    first.catalogueId === second.catalogueId &&
    first.name === second.name &&
    first.cellSize === second.cellSize &&
    JSON.stringify(first.frame) === JSON.stringify(second.frame) &&
    first.elements.length === second.elements.length &&
    first.elements.every((part, index) => isSamePart(part, second.elements[index]))
  );
}

function isSamePart(first: ImportedModelElement, second: ImportedModelElement | undefined): boolean {
  return first.name === second?.name && first.material === second.material && first.palette === second.palette && first.triangles === second.triangles;
}
