/**
 * Changes a Write, Erase or Dig block of a mod into a solid, from which the core makes voxels (`core/voxel/solids`).
 */

import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { remember } from "../../../core/remember.ts";
import type { MeshElement } from "../../../core/voxel/models/meshElement.ts";
import { ROUNDED_FORMS, type Solid } from "../../../core/voxel/solids/solidTypes.ts";
import { VOXEL_SOLID_UNIT, type VoxelSolid, voxelSolidOf } from "../blocks/voxelSolid.ts";
import { type ImportedModel, modelWithPartMaterials } from "../document/importedModel.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import { decodeTriangles } from "../document/modelTriangles.ts";

/** A solid whose model is still the one of the mod: its triangles are not decoded. */
export type BlockSolid = Omit<Solid, "mesh"> & { readonly model?: ImportedModel };

/**
 * The solid of a block, in the frame of a piece that has its origin at `origin`. Null: the block takes the form of a
 * model that the mod no longer has.
 */
export function solidOfBlock(block: ModPlacement, origin: Vector3, models: readonly ImportedModel[] = []): BlockSolid | null {
  const settings = voxelSolidOf(block);
  const { form, effect, material } = settings;
  const model = form === "model" ? modelOfBlock(settings, models) : undefined;
  if (form === "model" && model === undefined) {
    return null;
  }
  return {
    form,
    effect,
    material,
    center: mapVector(block.position, (value, axis) => value - origin[axis]),
    // A model has a size of its own, so its stretch is 1 when it keeps this size.
    size: mapVector(block.scale, (value) => value * (form === "model" ? 1 : VOXEL_SOLID_UNIT)),
    rotation: block.rotation,
    ...(model === undefined ? {} : { model }),
    ...shapeOf(settings),
  };
}

/** The settings of the shape that this form can have. */
function shapeOf({ form, sides, rounding = 0, relief, reliefOff }: VoxelSolid): Pick<Solid, "sides" | "rounding" | "relief"> {
  const hasRelief = form !== "model" && relief !== undefined && relief.strength > 0 && reliefOff !== true;
  return {
    ...(form === "cylinder" && sides !== undefined ? { sides } : {}),
    ...(ROUNDED_FORMS.includes(form) && rounding > 0 ? { rounding } : {}),
    ...(hasRelief ? { relief } : {}),
  };
}

function modelOfBlock({ model: id, effect, partMaterials }: VoxelSolid, models: readonly ImportedModel[]): ImportedModel | undefined {
  const model = models.find((candidate) => candidate.id === id);
  return model === undefined || effect !== "write" ? model : withMaterials(model, partMaterials);
}

/**
 * The models with the materials of a block, by model then by materials. The same materials give the same object, so the
 * triangles of a model are decoded once for all its blocks.
 */
const modelsWithMaterials = new WeakMap<ImportedModel, Map<string, ImportedModel>>();

function withMaterials(model: ImportedModel, partMaterials: readonly (string | null)[] | undefined): ImportedModel {
  const made = modelWithPartMaterials(model, partMaterials);
  if (made === model) {
    return model;
  }
  const known = modelsWithMaterials.get(model) ?? new Map<string, ImportedModel>();
  modelsWithMaterials.set(model, known);
  return remember(known, made.elements.map(({ material }) => material).join(","), () => made);
}

/** The triangles of each model. They are decoded once. */
const decodedModels = new WeakMap<ImportedModel, MeshElement[]>();

function modelMesh(model: ImportedModel): MeshElement[] {
  const known = decodedModels.get(model);
  if (known !== undefined) {
    return known;
  }
  const mesh = model.elements.map(({ triangles, material }) => ({ triangles: decodeTriangles(triangles), material }));
  decodedModels.set(model, mesh);
  return mesh;
}

/** The solid with the triangles of its model. */
export function solidOfBlockSolid({ model, ...solid }: BlockSolid): Solid {
  return model === undefined ? solid : { ...solid, mesh: modelMesh(model) };
}
