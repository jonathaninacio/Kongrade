/**
 * The models of the user in a mod.
 *
 * A mod has its own copy of each model that it uses. So a session can be given to someone else, and a mod that is not
 * open never changes. The copy says which model of the catalogue it comes from (`catalogueId`). While the mod is open,
 * its copy and the model of the catalogue stay the same:
 * - a change in Voxelize goes to the copies of the open mod (`withModelsFollowing`);
 * - a material chosen in Create goes to the catalogue (`withMaterialsOfMod`).
 *
 * A mod can also have models that never were in the catalogue: the sessions of Kongrade 0.1 kept their models there. The
 * catalogue shows them while this mod is open.
 */

import { type ImportedModel, type ImportedModelElement, modelKey, modelsOf, withModel } from "../../document/importedModel.ts";
import type { ModDocument } from "../../document/modDocument.ts";
import { paletteOfParts, USUAL_MODEL_MATERIAL } from "../../document/modelMaterials.ts";
import { modelIdsOf } from "../builds/buildLinks.ts";
import { type MyModels, withoutWorkedModel, withVoxels } from "./myModels.ts";

/** The models of the user, and the open mod. A change can touch both, and it is one step of Undo. */
export interface ModelsAndMod {
  readonly mine: MyModels;
  readonly document: ModDocument | null;
}

/** A model that Create can place. */
export interface OfferedModel {
  /** The key of its card in the catalogue. */
  readonly key: string;
  /** The model as the mod has it, or will have it. */
  readonly model: ImportedModel;
}

const MY_MODEL_KEY_PREFIX = "my-model:";

export function myModelKey(id: string): string {
  return `${MY_MODEL_KEY_PREFIX}${id}`;
}

/** The models of the catalogue, then those that only the mod has. */
export function offeredModels(models: readonly ImportedModel[], document: ModDocument | null): OfferedModel[] {
  const ofModOnly = document === null ? [] : modelsOf(document).filter(({ catalogueId }) => catalogueId === undefined);
  return [
    ...models.map((model) => ({ key: myModelKey(model.id), model: { ...model, catalogueId: model.id } })),
    ...ofModOnly.map((model) => ({ key: modelKey(model.id), model })),
  ];
}

/** The models that a block of the mod can take its form from: those of the mod, then the others of the catalogue. */
export function modelsForBlocks(models: readonly ImportedModel[], document: ModDocument): ImportedModel[] {
  const ofMod = modelsOf(document);
  const isInMod = (id: string): boolean => ofMod.some(({ catalogueId }) => catalogueId === id);
  return [...ofMod, ...models.filter(({ id }) => !isInMod(id)).map((model) => ({ ...model, catalogueId: model.id }))];
}

/** The keys of the cards whose model is placed in the mod. */
export function usedModelKeys(document: ModDocument): string[] {
  const placed = new Set(document.placements.map(({ assetKey }) => assetKey));
  return modelsOf(document).flatMap(({ id, catalogueId }) =>
    placed.has(modelKey(id)) && catalogueId !== undefined ? [myModelKey(catalogueId)] : []);
}

// ---------- The mod and the catalogue follow each other ----------

/** The mod after a change of the catalogue: its copies of the models that changed become the new ones. */
export function withModelsFollowing(document: ModDocument, before: readonly ImportedModel[], after: readonly ImportedModel[]): ModDocument {
  const changed = new Map(after.filter((model) => !before.includes(model)).map((model) => [model.id, model]));
  return modelsOf(document).reduce((mod, { id, catalogueId }) => {
    const model = changed.get(catalogueId ?? "");
    return model === undefined ? mod : withModel(mod, { ...model, id, catalogueId }).document;
  }, document);
}

/** The catalogue after a change of the mod: a model takes the materials that the user chose on its copy in Create. */
export function withMaterialsOfMod(mine: MyModels, before: ModDocument, after: ModDocument): MyModels {
  if (before.models === after.models) {
    return mine;
  }
  return modelsOf(after).reduce((changed, { id, catalogueId, elements }) => {
    const old = modelsOf(before).find((model) => model.id === id);
    if (old === undefined || catalogueId === undefined || hasSameMaterials(old.elements, elements)) {
      return changed;
    }
    const taken = <Model extends { readonly id: string; readonly elements: readonly ImportedModelElement[] }>(model: Model): Model =>
      model.id === catalogueId ? { ...model, elements: withMaterialsOf(model.elements, elements) } : model;
    return { models: changed.models.map(taken), drafts: changed.drafts.map(taken) };
  }, mine);
}

function hasSameMaterials(first: readonly ImportedModelElement[], second: readonly ImportedModelElement[]): boolean {
  return first.length === second.length && first.every(({ material, palette }, index) => material === second[index]?.material && palette === second[index].palette);
}

/**
 * The parts with the materials of the same parts in the mod. The parts of a model can come and go, so a part is known by
 * its name. A part that the mod does not have keeps its material, or takes the usual one in another palette.
 */
function withMaterialsOf(parts: readonly ImportedModelElement[], ofMod: readonly ImportedModelElement[]): ImportedModelElement[] {
  const palette = paletteOfParts(ofMod);
  const isOtherPalette = palette !== paletteOfParts(parts);
  return parts.map((part, index) => {
    const same = ofMod[index]?.name === part.name ? ofMod[index] : ofMod.find(({ name }) => name === part.name);
    return { ...part, palette, material: same?.material ?? (isOtherPalette ? USUAL_MODEL_MATERIAL : part.material) };
  });
}

// ---------- From the mod to the catalogue, and out of it ----------

/**
 * Puts a model that only the mod has in the catalogue, so that Voxelize can change it. `newId` is its id there. A model
 * that the user deleted from the catalogue comes back in the same way.
 */
export function withModelBrought(mine: MyModels, document: ModDocument, id: string, newId: string): ModelsAndMod {
  const model = modelsOf(document).find((candidate) => candidate.id === id);
  if (model === undefined) {
    return { mine, document };
  }
  const { catalogueId = newId, ...kept } = model;
  return { mine: withVoxels(mine, { ...kept, id: catalogueId }), document: withModel(document, { ...model, catalogueId }).document };
}

/**
 * Takes the card of a model away. The copies of the model in the mod stay, and so does what the mod needs to draw them.
 * A model that only the mod has gets `newId`: the mod then says that it comes from a catalogue which has it no more.
 */
export function withoutOfferedModel({ mine, document }: ModelsAndMod, { model }: OfferedModel, newId: string): ModelsAndMod {
  if (model.catalogueId !== undefined) {
    return { mine: withoutWorkedModel(mine, model.catalogueId), document };
  }
  return { mine, document: document === null ? null : withModel(document, { ...model, catalogueId: newId }).document };
}

/**
 * The mod without the models of the catalogue that nothing in it uses any more. A model that only the mod has stays: it
 * is nowhere else.
 */
export function withUsedModelsOnly(document: ModDocument): ModDocument {
  const used = new Set(document.placements.flatMap(modelIdsOf));
  const kept = modelsOf(document).filter(({ id, catalogueId }) => catalogueId === undefined || used.has(id));
  return kept.length === modelsOf(document).length ? document : { ...document, models: kept };
}
